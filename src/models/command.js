const mongoose = require("mongoose");
const Schema = mongoose.Schema;
const model = mongoose.model;

const commandSchema = new Schema({
  _id: mongoose.Schema.Types.ObjectId,
  user: {
    ref: "User",
    type: mongoose.Schema.Types.ObjectId,
    required: true,
  },
  command: { type: String, required: true },
  image: String,
  cmdReturn: String,
  count: Number,
  audioYt: String,
  // How the audio file the bot plays was cut from its original (see src/audio/files.js).
  // Missing for audios that were never edited.
  audioSettings: {
    _id: false,
    start: Number,
    end: Number, // null: the end of the original
    gain: Number, // dB
    normalize: Boolean,
  },
  createdAt: { type: Date, default: Date.now },
  // Username of who created it, kept even if that user is deleted later.
  createdBy: String,
});

module.exports = model("Command", commandSchema);
