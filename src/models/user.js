const mongoose = require("mongoose");
const Schema = mongoose.Schema;
const model = mongoose.model;
const userSchema = new Schema({
  _id: mongoose.Schema.Types.ObjectId,
  username: { type: String, unique: true, required: true },
  name: { type: String, required: true },
  password: { type: String, required: true },
  // admin: everything. guest: can create and edit commands, can't delete them or see users.
  role: { type: String, enum: ["admin", "guest"], default: "guest" },
  createdAt: { type: Date, default: Date.now },
});

module.exports = model("User", userSchema);
