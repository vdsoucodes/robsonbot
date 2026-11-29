const audio = require("../../../audio/player");

module.exports = async (msg) => {
  if (!msg.member.voice.channel) {
    return msg.channel.send("Entre em algum canal de voz, por favor, meu anjo!");
  }
  audio.leave(msg.guild.id);
};
