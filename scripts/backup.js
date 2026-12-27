// Backs up Robson: every database collection, the audios/ folder and the admin scripts in
// scripts/ (some, like reset-password.js, are kept only on this PC), in one archive.
//   node scripts/backup.js                 writes ~/robson-backups/robson-<date>.tar.gz
//   node scripts/backup.js --dir <folder>  writes the archive to another folder
//   node scripts/backup.js --keep 10       also deletes the oldest backups, keeping 10
// Restore with scripts/restore.js. Uses the database settings from .env.
require("dotenv").config({ quiet: true });
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const mongoose = require("mongoose");
const connectDB = require("../src/data/db");

const ROOT = path.join(__dirname, "..");
const DEFAULT_DIR = path.join(os.homedir(), "robson-backups");
const PREFIX = "robson-";
const { EJSON } = mongoose.mongo.BSON;

function option(name) {
  const i = process.argv.indexOf(name);
  return i === -1 ? undefined : process.argv[i + 1];
}

// 2026-12-27 21:05:09 -> 2026-12-27_210509 (sorts by date, safe in file names)
const stamp = (date = new Date()) => {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(
    date.getHours()
  )}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
};

/**
 * Writes a backup archive into `dir` and returns its path and what it holds.
 * Needs an open database connection.
 */
async function createBackup(dir = DEFAULT_DIR, label = "") {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "robson-backup-"));
  try {
    const dbDir = path.join(work, "db");
    fs.mkdirSync(dbDir);
    const counts = {};
    const collections = await mongoose.connection.db.listCollections({}, { nameOnly: true }).toArray();
    for (const { name } of collections) {
      if (name.startsWith("system.")) continue;
      const docs = await mongoose.connection.db.collection(name).find().toArray();
      // Canonical Extended JSON keeps ObjectIds and dates as they are.
      fs.writeFileSync(path.join(dbDir, `${name}.json`), EJSON.stringify(docs, null, 1, { relaxed: false }));
      counts[name] = docs.length;
    }

    // Audio files to play (the originals in audios/sources are backed up too, not counted).
    const audioDir = path.join(ROOT, "audios");
    const audios = fs.existsSync(audioDir)
      ? fs.readdirSync(audioDir).filter((f) => !f.startsWith(".") && fs.statSync(path.join(audioDir, f)).isFile())
      : [];
    const scriptDir = path.join(ROOT, "scripts");
    const scripts = fs.existsSync(scriptDir) ? fs.readdirSync(scriptDir).filter((f) => f.endsWith(".js")) : [];
    const manifest = {
      createdAt: new Date().toISOString(),
      database: mongoose.connection.name,
      collections: counts,
      audioFiles: audios.length,
      scripts,
    };
    fs.writeFileSync(path.join(work, "manifest.json"), JSON.stringify(manifest, null, 2));

    // The archive holds the users' password hashes: only this user may read it.
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const file = path.join(dir, `${PREFIX}${stamp()}${label ? `-${label}` : ""}.tar.gz`);
    const tarArgs = ["-czf", file, "-C", work, "manifest.json", "db"];
    // Files starting with a dot are half-written uploads.
    if (fs.existsSync(audioDir)) tarArgs.push("--exclude", ".*", "-C", ROOT, "audios");
    for (const script of scripts) tarArgs.push("-C", ROOT, `scripts/${script}`);
    execFileSync("tar", tarArgs);
    fs.chmodSync(file, 0o600);
    return { file, manifest };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/** Deletes the oldest backups in `dir`, keeping the newest `keep`. Returns the deleted files. */
function pruneBackups(dir, keep) {
  const backups = fs
    .readdirSync(dir)
    .filter((f) => f.startsWith(PREFIX) && f.endsWith(".tar.gz"))
    .sort();
  const old = backups.slice(0, Math.max(0, backups.length - keep));
  old.forEach((f) => fs.rmSync(path.join(dir, f)));
  return old;
}

async function main() {
  const dir = path.resolve(option("--dir") || DEFAULT_DIR);
  const keep = option("--keep");
  if (keep !== undefined && !(Number(keep) >= 1)) throw new Error("--keep needs a number of backups, 1 or more");

  // Read from a secondary when possible, to stay off the primary that serves the bot.
  await connectDB({ readPreference: "secondaryPreferred" });
  const { file, manifest } = await createBackup(dir);
  const size = (fs.statSync(file).size / 1024 / 1024).toFixed(1);
  const docs = Object.entries(manifest.collections)
    .map(([name, n]) => `${name}: ${n}`)
    .join(", ");
  console.log(`Backup written: ${file} (${size} MB)`);
  console.log(`  ${docs}; ${manifest.audioFiles} audio files; ${manifest.scripts.length} scripts`);
  if (keep !== undefined) {
    const removed = pruneBackups(dir, Number(keep));
    if (removed.length) console.log(`  Deleted ${removed.length} old backup(s), keeping the newest ${keep}.`);
  }
}

if (require.main === module) {
  main()
    .catch((error) => {
      console.error("Error:", error.message);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}

module.exports = { createBackup, DEFAULT_DIR };
