// Discord bot only. See server.js to run the bot and the API in one process.
require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("./src/data/db");
const { startBot, stopBot } = require("./src/bot");
const { onShutdown, run } = require("./src/lifecycle");

run(async () => {
  await connectDB();
  await startBot();
  onShutdown(async () => {
    await stopBot();
    await mongoose.disconnect();
  });
});
