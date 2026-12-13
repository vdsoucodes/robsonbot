const commandsController = require("../../../controllers/commands");

module.exports = async (msg) => {
  const commands = await commandsController.listCommands();
  const names = commands.map((cmd) => `!${cmd.command}`).join(", ");
  let text = `Total: ${commands.length} comandos. ${names}.`;
  // Discord messages are limited to 2000 characters.
  if (text.length > 2000) text = text.slice(0, 1997) + "...";
  await msg.channel.send(text);
};
