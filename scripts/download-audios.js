// Downloads the YouTube audio of every audio command into audios/<command>.opus, so the bot
// can play them without YouTube (which blocks most cloud/VPS IPs). Commands that already have
// a file in audios/ are skipped, so it is safe to run again after adding new commands.
//
// Run it from a home connection, with yt-dlp installed:
//   node scripts/download-audios.js [--cookies-from-browser firefox] [only these commands...]
// Any --flag (and its value) is passed on to yt-dlp, e.g. for age-restricted videos.
require("dotenv").config();
const { spawnSync } = require("child_process");
const mongoose = require("mongoose");
const ffmpegPath = require("ffmpeg-static");
const connectDB = require("../src/data/db");
const commandsController = require("../src/controllers/commands");
const { findLocalAudio, AUDIO_DIR, JOKE_AUDIO } = require("../src/audio/player");

const MAX_DURATION = 10 * 60; // seconds; longer videos are skipped and reported

// Splits the arguments into yt-dlp flags (--x value) and command names.
const ytdlpArgs = [];
const only = [];
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith("--")) {
    ytdlpArgs.push(argv[i]);
    if (argv[i + 1] && !argv[i + 1].startsWith("--")) ytdlpArgs.push(argv[++i]);
  } else {
    only.push(argv[i]);
  }
}

function download(name, url) {
  const result = spawnSync(
    "yt-dlp",
    [
      "--no-playlist",
      "--js-runtimes", "node",
      "--ffmpeg-location", ffmpegPath,
      "--match-filter", `duration < ${MAX_DURATION}`,
      "-f", "bestaudio",
      "-x", "--audio-format", "opus",
      "-o", `${AUDIO_DIR}/${name}.%(ext)s`,
      "--quiet", "--no-warnings",
      ...ytdlpArgs,
      url,
    ],
    { encoding: "utf8" }
  );
  if (result.error) throw result.error; // yt-dlp not installed
  return { ok: result.status === 0 && Boolean(findLocalAudio(name)), output: (result.stderr || result.stdout).trim() };
}

(async () => {
  // Read-only, so a secondary is fine (keeps working while Atlas has no primary).
  await connectDB({ readPreference: "secondaryPreferred" });
  const items = (await commandsController.listAudioCommands()).map((c) => ({ name: c.command, url: c.audioYt }));
  if (process.env.JOKE) items.push({ name: JOKE_AUDIO, url: process.env.JOKE });

  const todo = items.filter((it) => (only.length === 0 || only.includes(it.name)) && !findLocalAudio(it.name));
  console.log(`${items.length} audios, ${todo.length} to download.`);

  const failed = [];
  for (const [i, it] of todo.entries()) {
    const { ok, output } = download(it.name, it.url);
    console.log(`[${i + 1}/${todo.length}] ${ok ? "ok  " : "FAIL"} ${it.name}${ok ? "" : `  ${it.url}`}`);
    if (!ok) failed.push({ ...it, reason: output.split("\n").pop() || "skipped (too long?)" });
  }

  if (failed.length) {
    console.log(`\n${failed.length} failed:`);
    for (const f of failed) console.log(`- ${f.name} (${f.url}): ${f.reason}`);
  }
  await mongoose.disconnect();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
