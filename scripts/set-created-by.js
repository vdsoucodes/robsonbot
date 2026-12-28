// Fills in "Created by" for commands that don't have it yet (commands made before it existed).
//   node scripts/set-created-by.js <name>                    shows what would change
//   node scripts/set-created-by.js <name> --keep a,b --yes   changes it
// Commands created by the users listed in --keep get those users' names; all the others get
// <name>. Commands that already have "Created by" are never changed.
// Uses the database settings from .env.
require("dotenv").config({ quiet: true });
const mongoose = require("mongoose");
const connectDB = require("../src/data/db");
const Commands = require("../src/models/command");
const Users = require("../src/models/user");

function option(name) {
  const i = process.argv.indexOf(name);
  return i === -1 ? undefined : process.argv[i + 1];
}

async function main() {
  const name = process.argv[2];
  if (!name || name.startsWith("--")) {
    throw new Error("Usage: node scripts/set-created-by.js <name> [--keep user1,user2] [--yes]");
  }
  const keep = (option("--keep") || "").split(",").map((u) => u.trim()).filter(Boolean);
  const apply = process.argv.includes("--yes");
  await connectDB();

  const keptUsers = await Users.find({ username: { $in: keep } }).select("username").lean();
  const missing = keep.filter((u) => !keptUsers.some((k) => k.username === u));
  if (missing.length) throw new Error(`No user named: ${missing.join(", ")}`);

  const without = { createdBy: { $in: [null, ""] } };
  const plan = [];
  for (const user of keptUsers) {
    const n = await Commands.countDocuments({ ...without, user: user._id });
    plan.push({ filter: { ...without, user: user._id }, name: user.username, n });
  }
  const rest = { ...without, user: { $nin: keptUsers.map((u) => u._id) } };
  plan.push({ filter: rest, name, n: await Commands.countDocuments(rest) });

  for (const step of plan) console.log(`  ${step.n} command(s) -> created by ${step.name}`);
  if (!apply) {
    console.log("Nothing changed. Add --yes to apply.");
    return;
  }
  for (const step of plan) await Commands.updateMany(step.filter, { $set: { createdBy: step.name } });
  console.log("Done.");
}

main()
  .catch((error) => {
    console.error("Error:", error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
