const commandsController = require("../../controllers/commands");
const audio = require("../../audio/player");

const NOT_IN_VOICE = "Entre em algum canal de voz, por favor, meu anjo!";

// Commands stored in MongoDB (managed through the API / web page).
module.exports = async (msg, name, args) => {
  if (name === "linda" || name === "lindo") name = "lind";

  const result = await commandsController.getOneCommand(name);
  if (!result) return;

  // Audio command
  if (result.audioYt) {
    const voiceChannel = msg.member.voice.channel;
    if (!voiceChannel) return msg.channel.send(NOT_IN_VOICE);
    // A file in audios/ named after the command wins over the YouTube link.
    const localFile = audio.findLocalAudio(result.command);
    if (!localFile && !(await audio.isValidYoutubeUrl(result.audioYt))) {
      console.log("not a valid URL:", result.audioYt);
      return msg.channel.send("URL do áudio inválida :(");
    }
    try {
      if (localFile) await audio.playFile(voiceChannel, localFile);
      else await audio.playYoutube(voiceChannel, result.audioYt);
    } catch (error) {
      console.error("Failed to play audio:", error);
      msg.channel.send("Não consegui tocar esse áudio :(");
    }
    return;
  }

  // Text / image command
  if (result.command === "lind") {
    await msg.channel.send(msg.author.displayAvatarURL());
  }

  let count = null;
  if (typeof result.count === "number") {
    const updated = await commandsController.incrementCount(result.command);
    count = updated ? updated.count : result.count + 1;
  }

  let content = "";
  if (result.cmdReturn) {
    content = result.cmdReturn;
    if (count !== null) content += ` ${count} vezes`;
    // Texts ending with "." are sent as they are; otherwise add "!" (and the argument, if any).
    if (!/\.$/.test(result.cmdReturn)) {
      content += args[0] ? `, ${args[0]}!` : "!";
    }
  }

  const files = result.image ? [result.image] : [];
  if (!content && files.length === 0) return;
  await msg.channel.send({
    content: content || undefined,
    files,
    allowedMentions: { parse: ["users"] },
  });
};
