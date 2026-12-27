// Local audio files, named after their command: audios/<command>.<ext> (e.g. audios/rock.opus).
// Used by the bot to play them and by the API to upload, edit, rename and delete them.
//
// Uploads keep their original in audios/sources/<command>.opus (up to MAX_SOURCE_SECONDS).
// The file the bot plays is cut from it with the command's audio settings (start, end,
// volume, even volume), so the settings can be changed again without losing quality.
// Audios added before this existed have no original yet: their current file becomes it
// the first time their settings change.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { spawn } = require("child_process");
const ffmpegPath = require("ffmpeg-static");

const AUDIO_DIR = path.join(__dirname, "..", "..", "audios");
const AUDIO_EXTENSIONS = [".opus", ".ogg", ".mp3", ".m4a", ".webm", ".wav"];
// File name (in audios/) for the voice-channel joke audio (JOKE in .env).
const JOKE_AUDIO = "_joke";
const SOURCE_DIR = path.join(AUDIO_DIR, "sources");
// The audio the bot plays is at most this long.
const MAX_SECONDS = 120;
// Originals longer than this are cut when uploaded.
const MAX_SOURCE_SECONDS = 600;
// Volume change allowed in the settings, in dB.
const MAX_GAIN_DB = 20;
// Settings of a new upload: whole file (up to MAX_SECONDS), even volume on.
const DEFAULT_SETTINGS = { start: 0, end: null, gain: 0, normalize: true };

// Names with a slash or a leading dot could point outside audios/ or at a temporary file.
const isSafeName = (name) =>
  typeof name === "string" && name.length > 0 && !/[\\/]/.test(name) && !name.startsWith(".");

/** The path of the audio file for `name`, or null if there is none. */
function findLocalAudio(name) {
  if (!isSafeName(name)) return null;
  for (const ext of AUDIO_EXTENSIONS) {
    const file = path.join(AUDIO_DIR, name + ext);
    if (fs.existsSync(file)) return file;
  }
  return null;
}

const hasLocalAudio = (name) => Boolean(findLocalAudio(name));

/** Every audio file for `name` in `dir` (normally just one). */
const filesFor = (name, dir = AUDIO_DIR) =>
  isSafeName(name)
    ? AUDIO_EXTENSIONS.map((ext) => path.join(dir, name + ext)).filter((f) => fs.existsSync(f))
    : [];

/** The original of `name`'s audio, or its current file if it has no original. */
const findSource = (name) => filesFor(name, SOURCE_DIR)[0] || findLocalAudio(name);

/** Deletes the audio file(s) for `name`, original included. Returns true if there was one to play. */
async function removeAudio(name) {
  const files = filesFor(name);
  const all = [...files, ...filesFor(name, SOURCE_DIR)];
  await Promise.all(all.map((f) => fs.promises.rm(f, { force: true })));
  return files.length > 0;
}

/** Renames the audio file(s) of a command whose name changed, original included. */
async function renameAudio(oldName, newName) {
  if (oldName === newName || !isSafeName(newName)) return;
  for (const dir of [AUDIO_DIR, SOURCE_DIR]) {
    for (const file of filesFor(oldName, dir)) {
      await fs.promises.rename(file, path.join(dir, newName + path.extname(file)));
    }
  }
}

/**
 * Checks audio settings sent by a client. Returns { settings } with every field filled
 * in, or { error } with a message.
 */
function readSettings(body = {}) {
  const settings = { ...DEFAULT_SETTINGS, ...body };
  const { start, end, gain, normalize } = settings;
  if (typeof start !== "number" || !Number.isFinite(start) || start < 0 || start >= MAX_SOURCE_SECONDS) {
    return { error: `start must be a number of seconds from 0 to ${MAX_SOURCE_SECONDS}` };
  }
  if (end !== null && (typeof end !== "number" || !Number.isFinite(end) || end <= start)) {
    return { error: "end must be a number of seconds after start, or null for the end of the file" };
  }
  if (end !== null && end - start > MAX_SECONDS + 0.05) {
    return { error: `The audio can be at most ${MAX_SECONDS} seconds long` };
  }
  if (typeof gain !== "number" || !Number.isFinite(gain) || Math.abs(gain) > MAX_GAIN_DB) {
    return { error: `gain must be a number of dB from -${MAX_GAIN_DB} to ${MAX_GAIN_DB}` };
  }
  if (typeof normalize !== "boolean") return { error: "normalize must be true or false" };
  const round = (n) => Math.round(n * 100) / 100;
  return {
    settings: { start: round(start), end: end === null ? null : round(end), gain: round(gain), normalize },
  };
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const proc = spawn(ffmpegPath, args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    proc.stderr.on("data", (d) => {
      stderr = (stderr + d).slice(-2000);
    });
    proc.on("error", reject);
    proc.on("close", (code) => {
      if (code === 0) return resolve();
      const error = new Error(`ffmpeg exited with code ${code}: ${stderr.trim().split("\n").pop()}`);
      error.code = "NOT_AUDIO";
      reject(error);
    });
  });
}

// Temporary names start with a dot, so the bot never picks up a half-written file.
const tempFile = (dir) => path.join(dir, `.upload-${crypto.randomUUID()}.opus`);

/** ffmpeg audio filters for the volume settings. */
function volumeFilters({ gain, normalize }) {
  const filters = [];
  // EBU R128 loudness normalization: every clip ends up about as loud as the others.
  if (normalize) filters.push("loudnorm=I=-16:TP=-1.5:LRA=11");
  if (gain) filters.push(`volume=${gain}dB`);
  // Louder than the original can clip: keep the peaks just under full scale.
  if (gain > 0) filters.push("alimiter=limit=0.89:level=false");
  return filters;
}

/**
 * Cuts audios/<name>.opus, the file the bot plays, from `source` with `settings`
 * (see readSettings), replacing the previous one.
 */
async function renderAudio(name, source, settings) {
  const { start, end } = settings;
  const length = end === null ? MAX_SECONDS : Math.min(end - start, MAX_SECONDS);
  const filters = volumeFilters(settings);
  const tmp = tempFile(AUDIO_DIR);
  try {
    // prettier-ignore
    await runFfmpeg([
      "-hide_banner", "-nostdin", "-y",
      ...(start > 0 ? ["-ss", String(start)] : []),
      "-i", source,
      "-t", String(length),
      "-map", "0:a:0", "-vn", "-sn", "-dn", "-map_metadata", "-1",
      ...(filters.length ? ["-af", filters.join(",")] : []),
      "-ac", "2", "-ar", "48000", "-c:a", "libopus", "-b:a", "96k",
      "-f", "opus", tmp,
    ]);
    for (const old of filesFor(name)) await fs.promises.rm(old, { force: true });
    await fs.promises.rename(tmp, path.join(AUDIO_DIR, `${name}.opus`));
  } finally {
    await fs.promises.rm(tmp, { force: true });
  }
}

/**
 * Stores the uploaded file at `inputPath` as the original of `name`'s audio and cuts the
 * file the bot plays from it with `settings` (default: DEFAULT_SETTINGS). Replaces any
 * previous audio of that command. Rejects with code "NOT_AUDIO" when ffmpeg can't read
 * an audio stream from it.
 */
async function saveUploadedAudio(name, inputPath, settings = DEFAULT_SETTINGS) {
  if (!isSafeName(name)) throw new Error(`unsafe audio name: ${name}`);
  await fs.promises.mkdir(SOURCE_DIR, { recursive: true });
  const tmp = tempFile(SOURCE_DIR);
  try {
    // prettier-ignore
    await runFfmpeg([
      "-hide_banner", "-nostdin", "-y",
      "-i", inputPath,
      "-map", "0:a:0", "-vn", "-sn", "-dn", "-map_metadata", "-1",
      "-t", String(MAX_SOURCE_SECONDS),
      "-ac", "2", "-ar", "48000", "-c:a", "libopus", "-b:a", "128k",
      "-f", "opus", tmp,
    ]);
    const source = path.join(SOURCE_DIR, `${name}.opus`);
    for (const old of filesFor(name, SOURCE_DIR)) await fs.promises.rm(old, { force: true });
    await fs.promises.rename(tmp, source);
    await renderAudio(name, source, settings);
  } finally {
    await fs.promises.rm(tmp, { force: true });
  }
}

/**
 * Cuts `name`'s audio again with new `settings`. An audio without an original keeps its
 * current file as the original first. Returns false if the command has no audio.
 */
async function applySettings(name, settings) {
  if (!isSafeName(name)) throw new Error(`unsafe audio name: ${name}`);
  let source = filesFor(name, SOURCE_DIR)[0];
  if (!source) {
    const current = findLocalAudio(name);
    if (!current) return false;
    await fs.promises.mkdir(SOURCE_DIR, { recursive: true });
    source = path.join(SOURCE_DIR, name + path.extname(current));
    await fs.promises.copyFile(current, source);
  }
  await renderAudio(name, source, settings);
  return true;
}

module.exports = {
  AUDIO_DIR,
  AUDIO_EXTENSIONS,
  DEFAULT_SETTINGS,
  JOKE_AUDIO,
  MAX_GAIN_DB,
  MAX_SECONDS,
  MAX_SOURCE_SECONDS,
  applySettings,
  findLocalAudio,
  findSource,
  readSettings,
  hasLocalAudio,
  removeAudio,
  renameAudio,
  saveUploadedAudio,
};
