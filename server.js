// Bot and API in one process (handy for development, or a server without Docker).
// In Docker they run as two separate services: bot.js and api.js (see compose.yaml).
require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("./src/data/db");
const { app } = require("./src/api");
const { startBot, stopBot } = require("./src/bot");
const { onShutdown, run } = require("./src/lifecycle");
const PORT = process.env.PORT || 3000;

run(async () => {
  await connectDB();
  const server = app.listen(PORT, () => console.log("API listening on port", PORT));
  await startBot();
  onShutdown(async () => {
    await stopBot();
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  });
});
