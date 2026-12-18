const express = require("express");
const cors = require("cors");
const logger = require("morgan");
const { Client, GatewayIntentBits, Partials, Events, ActivityType } = require("discord.js");
const connectDB = require("./data/db");
const index = require("./routes/index");

// ---------- API ----------
const app = express();
app.use(cors());
app.use(logger("dev"));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(index);
app.get("/", (req, res) => {
  res.send("Hi 🤖 bip bop...");
});

// ---------- Discord bot ----------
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

const updatePresence = () => {
  client.user.setActivity(`Currently in ${client.guilds.cache.size} servers`, {
    type: ActivityType.Custom,
  });
};
client.once(Events.ClientReady, () => {
  console.log("Logged in as", client.user.tag);
  updatePresence();
});
client.on(Events.GuildCreate, updatePresence);
client.on(Events.GuildDelete, updatePresence);

// Public stats shown on the web page.
const Commands = require("./models/command");
app.get("/app/stats", async (req, res) => {
  try {
    const online = client.isReady();
    return res.status(200).json({
      online,
      servers: online ? client.guilds.cache.size : 0,
      commands: await Commands.estimatedDocumentCount(),
      uptimeHours: Math.floor(process.uptime() / 3600),
    });
  } catch (error) {
    console.log("Error:", error);
    return res.status(500).json({ success: false });
  }
});

module.exports = { app, connectDB, client };
