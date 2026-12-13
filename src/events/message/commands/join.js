const audio = require("../../../audio/player");

module.exports = async (msg) => {
  const voiceChannel = msg.member.voice.channel;
  if (!voiceChannel) {
    return msg.channel.send("Entre em algum canal de voz, por favor, meu anjo!");
  }
  audio.join(voiceChannel);
};
