// Local audio files, named after their command: audios/<command>.<ext> (e.g. audios/rock.opus).
// Used by the bot to play them and by the API to upload, rename and delete them.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { spawn } = require("child_process");
const ffmpegPath = require("ffmpeg-static");

const AUDIO_DIR = path.join(__dirname, "..", "..", "audios");
const AUDIO_EXTENSIONS = [".opus", ".ogg", ".mp3", ".m4a", ".webm", ".wav"];
// File name (in audios/) for the voice-channel joke audio (JOKE in .env).
const JOKE_AUDIO = "_joke";
// Uploads longer than this are cut.
const MAX_SECONDS = 120;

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

/** Every audio file for `name` (normally just one). */
const filesFor = (name) =>
  isSafeName(name)
    ? AUDIO_EXTENSIONS.map((ext) => path.join(AUDIO_DIR, name + ext)).filter((f) => fs.existsSync(f))
    : [];

/** Deletes the audio file(s) for `name`. Returns true if there was one. */
async function removeAudio(name) {
  const files = filesFor(name);
  await Promise.all(files.map((f) => fs.promises.rm(f, { force: true })));
  return files.length > 0;
}

/** Renames the audio file(s) of a command whose name changed. */
async function renameAudio(oldName, newName) {
  if (oldName === newName || !isSafeName(newName)) return;
  for (const file of filesFor(oldName)) {
    await fs.promises.rename(file, path.join(AUDIO_DIR, newName + path.extname(file)));
  }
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

/**
 * Converts the uploaded file at `inputPath` to Opus and stores it as audios/<name>.opus,
 * replacing any previous audio of that command. Rejects with code "NOT_AUDIO" when
 * ffmpeg can't read an audio stream from it.
 */
async function saveUploadedAudio(name, inputPath) {
  if (!isSafeName(name)) throw new Error(`unsafe audio name: ${name}`);
  await fs.promises.mkdir(AUDIO_DIR, { recursive: true });
  // Temporary names start with a dot, so the bot never picks up a half-written file.
  const tmp = path.join(AUDIO_DIR, `.upload-${crypto.randomUUID()}.opus`);
  try {
    // prettier-ignore
    await runFfmpeg([
      "-hide_banner", "-nostdin", "-y",
      "-i", inputPath,
      "-map", "0:a:0", "-vn", "-sn", "-dn", "-map_metadata", "-1",
      "-t", String(MAX_SECONDS),
      "-ac", "2", "-ar", "48000", "-c:a", "libopus", "-b:a", "96k",
      "-f", "opus", tmp,
    ]);
    await removeAudio(name);
    await fs.promises.rename(tmp, path.join(AUDIO_DIR, `${name}.opus`));
  } finally {
    await fs.promises.rm(tmp, { force: true });
  }
}

module.exports = {
  AUDIO_DIR,
  AUDIO_EXTENSIONS,
  JOKE_AUDIO,
  MAX_SECONDS,
  findLocalAudio,
  hasLocalAudio,
  removeAudio,
  renameAudio,
  saveUploadedAudio,
};
