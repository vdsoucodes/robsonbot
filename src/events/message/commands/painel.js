const { PermissionFlagsBits } = require("discord.js");
const soundboard = require("../../../soundboard");

// Posts the audio panel (one button per audio command) in the current channel,
// replacing the panel already there. Run it again after adding or removing audios.
module.exports = async (msg) => {
  if (!msg.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
    return msg.channel.send("Só quem pode gerenciar o servidor pode criar o painel.");
  }
  await msg.delete().catch(() => {});
  await soundboard.postPanel(msg.channel);
};
