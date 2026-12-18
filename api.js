// API only. See server.js to run the bot and the API in one process.
require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("./src/data/db");
const { app } = require("./src/api");
const { onShutdown, run } = require("./src/lifecycle");
const PORT = process.env.PORT || 3000;

run(async () => {
  await connectDB();
  const server = app.listen(PORT, () => console.log("API listening on port", PORT));
  onShutdown(async () => {
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  });
});
