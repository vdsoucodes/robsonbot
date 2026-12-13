const fs = require("fs");
const path = require("path");
const dbCommand = require("./dbCommand");

// Commands implemented in code: one file per command in ./commands
const commandsList = {};
const dir = path.join(__dirname, "commands");
for (const file of fs.readdirSync(dir)) {
  if (file.endsWith(".js")) {
    const command = path.basename(file, ".js");
    commandsList[command] = require(path.join(dir, file));
  }
}

module.exports = async (msg) => {
  if (msg.author.bot || !msg.guild) return;
  if (!msg.content.startsWith("!")) return;

  const args = msg.content.slice(1).trim().split(/\s+/);
  const name = args.shift() || "";
  if (!name) return;

  if (Object.prototype.hasOwnProperty.call(commandsList, name)) {
    return commandsList[name](msg, args);
  }
  // Otherwise, look for a command stored in the database.
  return dbCommand(msg, name, args);
};
