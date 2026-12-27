// Sets the role of web page users, straight in the database.
//   node scripts/set-role.js                       lists the users and their roles
//   node scripts/set-role.js <username> <role>     role: admin or guest
// Useful to make the first admins, or if no admin can log in. Uses the database settings from .env.
require("dotenv").config({ quiet: true });
const mongoose = require("mongoose");
const connectDB = require("../src/data/db");
const Users = require("../src/models/user");

const ROLES = Users.schema.path("role").enumValues;

async function main() {
  const [username, role] = process.argv.slice(2);
  if (username && !ROLES.includes(role)) {
    throw new Error(`Usage: node scripts/set-role.js <username> <${ROLES.join("|")}>`);
  }
  await connectDB();
  if (username) {
    const user = await Users.findOneAndUpdate({ username }, { $set: { role } }, { returnDocument: "after" });
    if (!user) throw new Error(`No user named "${username}"`);
    console.log(`${username} is now ${role}.`);
  }
  const users = await Users.find().select("username role").sort({ username: 1 }).lean();
  console.log("\nUsers:");
  for (const u of users) console.log(`  ${u.username}  ${u.role || "guest (no role set)"}`);
}

main()
  .catch((error) => {
    console.error("Error:", error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
