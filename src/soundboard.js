const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require("discord.js");
const commandsController = require("./controllers/commands");
const audio = require("./audio/player");

// Button custom ids: "sb:<command>" plays a command's audio, "sb-stop" stops playback.
const PLAY_PREFIX = "sb:";
const STOP_ID = "sb-stop";

// Discord limits: 5 buttons per row, 5 rows per message, 80 characters per label.
const BUTTONS_PER_ROW = 5;
const ROWS_PER_MESSAGE = 5;
const BUTTONS_PER_MESSAGE = BUTTONS_PER_ROW * ROWS_PER_MESSAGE;

// Audios whose YouTube video was deleted or made private. They stay out of the panel
// until a file for them is added to audios/ (see audio.findLocalAudio).
const UNAVAILABLE = new Set([
  "art",
  "eusoulouco",
  "fode",
  "ih",
  "jojo",
  "limpa",
  "mutirão",
  "ouvido",
  "paola",
  "putaria",
  "responde",
  "sapatonas",
  "seliga",
]);
const isPlayable = (cmd) => !UNAVAILABLE.has(cmd.command) || Boolean(audio.findLocalAudio(cmd.command));

const chunk = (list, size) => {
  const chunks = [];
  for (let i = 0; i < list.length; i += size) chunks.push(list.slice(i, i + size));
  return chunks;
};

/** Message payloads for the panel: a header with a stop button, then the audio buttons. */
async function buildPanel() {
  const commands = await commandsController.listAudioCommands();
  const buttons = commands
    .filter(isPlayable)
    .filter((cmd) => (PLAY_PREFIX + cmd.command).length <= 100) // custom id limit
    .map((cmd) =>
      new ButtonBuilder()
        .setCustomId(PLAY_PREFIX + cmd.command)
        .setLabel(cmd.command.slice(0, 80))
        .setStyle(ButtonStyle.Secondary)
    );

  const header = {
    content:
      "🔊 **Painel de áudios**\nEntre num canal de voz e clique num botão para o Robson tocar o áudio.",
    components: [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(STOP_ID).setLabel("Parar").setEmoji("⏹️").setStyle(ButtonStyle.Danger)
      ),
    ],
  };
  const pages = chunk(buttons, BUTTONS_PER_MESSAGE).map((page) => ({
    components: chunk(page, BUTTONS_PER_ROW).map((row) => new ActionRowBuilder().addComponents(row)),
  }));
  return [header, ...pages];
}

const isPanelMessage = (msg, botId) =>
  msg.author.id === botId &&
  msg.components.some((row) =>
    row.components.some((c) => c.customId === STOP_ID || c.customId?.startsWith(PLAY_PREFIX))
  );

/** Deletes the panel messages already in `channel` and posts a fresh panel. */
async function postPanel(channel) {
  const recent = await channel.messages.fetch({ limit: 100 });
  for (const msg of recent.values()) {
    if (isPanelMessage(msg, channel.client.user.id)) await msg.delete().catch(() => {});
  }
  const payloads = await buildPanel();
  for (const payload of payloads) await channel.send(payload);
  return payloads.length - 1; // number of audio pages
}

const replyPrivately = (interaction, content) => {
  const payload = { content, flags: MessageFlags.Ephemeral };
  return interaction.deferred || interaction.replied
    ? interaction.followUp(payload)
    : interaction.reply(payload);
};

/** Handles a click on a panel button. Returns false if the button is not from the panel. */
async function handleButton(interaction) {
  const id = interaction.customId;
  if (id !== STOP_ID && !id.startsWith(PLAY_PREFIX)) return false;
  if (!interaction.inGuild()) return true;

  if (id === STOP_ID) {
    audio.stop(interaction.guildId);
    await interaction.deferUpdate();
    return true;
  }

  const voiceChannel = interaction.member.voice?.channel;
  if (!voiceChannel) {
    await replyPrivately(interaction, "Entre em algum canal de voz, por favor, meu anjo!");
    return true;
  }

  const command = await commandsController.getOneCommand(id.slice(PLAY_PREFIX.length));
  if (!command || !command.audioYt) {
    await replyPrivately(interaction, "Esse áudio não existe mais. Peça para alguém rodar `!painel` de novo.");
    return true;
  }

  // Acknowledge the click right away (Discord allows 3 seconds) without posting anything.
  await interaction.deferUpdate();
  audio.playCommand(voiceChannel, command).catch((error) => {
    console.error("Failed to play audio from the panel:", error.message);
    replyPrivately(interaction, "Não consegui tocar esse áudio :(").catch(() => {});
  });
  return true;
}

module.exports = { postPanel, handleButton };
