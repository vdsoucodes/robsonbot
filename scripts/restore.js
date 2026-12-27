// Restores a backup made by scripts/backup.js.
//   node scripts/restore.js <archive>            restores the database and the audio files
//   node scripts/restore.js <archive> --db       only the database
//   node scripts/restore.js <archive> --audios   only the audio files
//   node scripts/restore.js <archive> --scripts  only scripts missing from scripts/ (never
//                                                replaces one that exists, it may be newer)
//   node scripts/restore.js <archive> --check    only shows what the archive holds
// Before changing anything it makes a fresh backup (labelled "before-restore"), so a
// restore can be undone, and it asks for confirmation. Stop the bot and API first
// (docker compose down). Uses the database settings from .env.
require("dotenv").config({ quiet: true });
const fs = require("fs");
const os = require("os");
const path = require("path");
const readline = require("readline");
const { execFileSync } = require("child_process");
const mongoose = require("mongoose");
const connectDB = require("../src/data/db");
const { createBackup, DEFAULT_DIR } = require("./backup");

const ROOT = path.join(__dirname, "..");
const AUDIO_DIR = path.join(ROOT, "audios");
const { EJSON } = mongoose.mongo.BSON;

function ask(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function readArchive(archive, work) {
  // Refuse archives with absolute paths or "..", so nothing lands outside the work folder.
  let entries;
  try {
    entries = execFileSync("tar", ["-tzf", archive], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
      .split("\n")
      .filter(Boolean);
  } catch (error) {
    throw new Error("This file is not a backup archive (.tar.gz)");
  }
  const bad = entries.find((e) => path.isAbsolute(e) || e.split("/").includes(".."));
  if (bad) throw new Error(`Unsafe path in the archive: ${bad}`);
  execFileSync("tar", ["-xzf", archive, "-C", work, "--no-same-owner"]);
  const manifestFile = path.join(work, "manifest.json");
  if (!fs.existsSync(manifestFile)) throw new Error("This is not a Robson backup (no manifest.json)");
  return JSON.parse(fs.readFileSync(manifestFile, "utf8"));
}

async function restoreDatabase(work) {
  const dbDir = path.join(work, "db");
  for (const file of fs.readdirSync(dbDir).filter((f) => f.endsWith(".json"))) {
    const name = path.basename(file, ".json");
    const docs = EJSON.parse(fs.readFileSync(path.join(dbDir, file), "utf8"), { relaxed: false });
    const collection = mongoose.connection.db.collection(name);
    await collection.deleteMany({});
    if (docs.length) await collection.insertMany(docs, { ordered: false });
    console.log(`  ${name}: ${docs.length} documents`);
  }
}

function restoreAudios(work) {
  const from = path.join(work, "audios");
  const files = fs.existsSync(from) ? fs.readdirSync(from) : [];
  fs.mkdirSync(AUDIO_DIR, { recursive: true });
  const backedUp = new Set(files);
  // Copies subfolders too (audios/sources holds the originals of edited audios).
  if (files.length) fs.cpSync(from, AUDIO_DIR, { recursive: true });
  console.log(`  ${files.filter((f) => f.includes(".")).length} audio files copied`);
  // Files added after the backup are kept, not deleted; list them so nothing is lost silently.
  const extra = fs.readdirSync(AUDIO_DIR).filter((f) => !f.startsWith(".") && !backedUp.has(f));
  if (extra.length) console.log(`  Kept ${extra.length} newer file(s) that are not in the backup: ${extra.join(", ")}`);
}

function restoreScripts(work) {
  const from = path.join(work, "scripts");
  const files = fs.existsSync(from) ? fs.readdirSync(from) : [];
  const to = path.join(ROOT, "scripts");
  const missing = files.filter((f) => !fs.existsSync(path.join(to, f)));
  for (const f of missing) fs.copyFileSync(path.join(from, f), path.join(to, f));
  console.log(missing.length ? `  Restored: ${missing.join(", ")}` : "  No script was missing.");
}

async function main() {
  const archive = process.argv[2];
  if (!archive || archive.startsWith("--")) {
    throw new Error("Usage: node scripts/restore.js <archive> [--db | --audios | --scripts | --check]");
  }
  if (!fs.existsSync(archive)) throw new Error(`No such file: ${archive}`);
  const flags = process.argv.slice(3);
  const check = flags.includes("--check");
  const onlyDb = flags.includes("--db");
  const onlyAudios = flags.includes("--audios");
  const onlyScripts = flags.includes("--scripts");
  const doDb = onlyDb || (!onlyAudios && !onlyScripts);
  const doAudios = onlyAudios || (!onlyDb && !onlyScripts);

  const work = fs.mkdtempSync(path.join(os.tmpdir(), "robson-restore-"));
  try {
    const manifest = readArchive(path.resolve(archive), work);
    console.log(`Backup from ${manifest.createdAt} (database "${manifest.database}")`);
    for (const [name, n] of Object.entries(manifest.collections)) console.log(`  ${name}: ${n}`);
    console.log(`  audio files: ${manifest.audioFiles}`);
    if (manifest.scripts) console.log(`  scripts: ${manifest.scripts.join(", ")}`);
    if (check) return;

    // Scripts only add missing files, so they need no confirmation, backup or database.
    if (onlyScripts && !onlyDb && !onlyAudios) {
      console.log("Restoring missing scripts:");
      restoreScripts(work);
      return;
    }

    if (!process.stdin.isTTY) throw new Error("Run this in a terminal: it asks for confirmation.");
    await connectDB();
    const what = [doDb && `the database "${mongoose.connection.name}"`, doAudios && "the audio files"]
      .filter(Boolean)
      .join(" and ");
    console.log(`\nThis replaces ${what} with the backup.`);
    const answer = await ask('Type "restore" to go on: ');
    if (answer !== "restore") {
      console.log("Nothing changed.");
      return;
    }

    const { file } = await createBackup(DEFAULT_DIR, "before-restore");
    console.log(`Current state saved first: ${file}`);
    if (doDb) {
      console.log("Restoring the database:");
      await restoreDatabase(work);
    }
    if (doAudios) {
      console.log("Restoring the audio files:");
      restoreAudios(work);
    }
    console.log("Done. Start the bot and API again (docker compose up -d).");
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

main()
  .catch((error) => {
    console.error("Error:", error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
