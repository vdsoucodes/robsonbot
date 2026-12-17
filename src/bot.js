const { Client, GatewayIntentBits, Partials, Events, ActivityType } = require("discord.js");
const BotStatus = require("./models/botStatus");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent, // privileged: enable it in the Developer Portal
    GatewayIntentBits.GuildMembers, // privileged: needed for guildMemberAdd
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessageTyping,
  ],
  partials: [Partials.Channel],
});

const messageCreate = require("./events/message/message");
const guildMemberAdd = require("./events/guildMemberAdd/guildMemberAdd");
const voiceStateUpdate = require("./events/voiceStateUpdate/voiceStateUpdate");
const typingStart = require("./events/typingStart/typingStart");
const interactionCreate = require("./events/interactionCreate/interactionCreate");

const safe = (handler) => async (...args) => {
  try {
    await handler(...args);
  } catch (error) {
    console.error("Event handler error:", error);
  }
};

client.on(Events.MessageCreate, safe(messageCreate));
client.on(Events.GuildMemberAdd, safe(guildMemberAdd));
client.on(Events.VoiceStateUpdate, safe(voiceStateUpdate));
client.on(Events.TypingStart, safe(typingStart));
client.on(Events.InteractionCreate, safe(interactionCreate));

// ---------- Status, read by the API's /app/stats ----------
const STATUS_INTERVAL_MS = 60 * 1000;
const startedAt = new Date();

const saveStatus = (online) =>
  BotStatus.updateOne(
    { _id: "bot" },
    { online, servers: online ? client.guilds.cache.size : 0, startedAt, updatedAt: new Date() },
    { upsert: true }
  ).catch((error) => console.error("Failed to save the bot status:", error.message));

const updatePresence = () => {
  client.user.setActivity(`Currently in ${client.guilds.cache.size} servers`, {
    type: ActivityType.Custom,
  });
  saveStatus(true);
};
client.once(Events.ClientReady, () => {
  console.log("Logged in as", client.user.tag);
  updatePresence();
  setInterval(() => saveStatus(client.isReady()), STATUS_INTERVAL_MS).unref();
});
client.on(Events.GuildCreate, updatePresence);
client.on(Events.GuildDelete, updatePresence);

async function startBot() {
  await client.login(process.env.token);
}

/** Marks the bot offline and disconnects from Discord. */
async function stopBot() {
  await saveStatus(false);
  await client.destroy();
}

module.exports = { client, startBot, stopBot };
