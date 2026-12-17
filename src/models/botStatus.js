const mongoose = require("mongoose");

// A single document (_id "bot") the bot keeps up to date, so the API can show its status
// without talking to the bot directly.
const botStatusSchema = new mongoose.Schema({
  _id: { type: String, default: "bot" },
  online: Boolean,
  servers: Number,
  startedAt: Date,
  updatedAt: Date,
});

module.exports = mongoose.model("BotStatus", botStatusSchema, "botstatus");
