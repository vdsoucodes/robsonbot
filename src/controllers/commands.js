const mongoose = require("mongoose");
const Commands = require("../models/command");

const EDITABLE_FIELDS = ["command", "image", "cmdReturn", "count", "audioYt"];
const PUBLIC_FIELDS = "command cmdReturn image count audioYt";

const pickEditable = (body = {}) => {
  const fields = {};
  for (const key of EDITABLE_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(body, key)) fields[key] = body[key];
  }
  return fields;
};

const invalidId = (res) =>
  res.status(400).json({ message: "Invalid id", success: false });

// ---------- Used by the bot ----------
exports.getOneCommand = (command) => Commands.findOne({ command: String(command) });

exports.listCommands = () => Commands.find().select(PUBLIC_FIELDS);

exports.listAudioCommands = () =>
  Commands.find({ audioYt: { $nin: [null, ""] } }).select("command audioYt").sort({ command: 1 });

exports.incrementCount = (command) =>
  Commands.findOneAndUpdate({ command }, { $inc: { count: 1 } }, { returnDocument: "after" });

// ---------- API handlers ----------
exports.getCommands = async (req, res) => {
  try {
    const commands = await exports.listCommands();
    return res.status(200).json({ Total: commands.length, commands });
  } catch (error) {
    console.log("Error: ", error);
    return res.status(500).json({ success: false, message: "Failed to list commands" });
  }
};

exports.getCommandById = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return invalidId(res);
  try {
    const command = await Commands.findById(req.params.id).select(PUBLIC_FIELDS);
    if (!command) return res.status(404).json({ message: "Not found", success: false });
    return res.status(200).json(command);
  } catch (error) {
    console.log("Error: ", error);
    return res.status(500).json({ success: false, message: "Failed to get command" });
  }
};

exports.addCommand = async (req, res) => {
  try {
    const fields = pickEditable(req.body);
    if (!fields.command) {
      return res.status(400).json({ message: "command is required", success: false });
    }
    const saveCommand = await new Commands({
      _id: new mongoose.Types.ObjectId(),
      user: req.userData.userId, // the logged-in user, from the JWT
      ...fields,
    }).save();
    return res.status(201).json({ saveCommand });
  } catch (error) {
    console.log("Error: ", error);
    return res.status(500).json({ message: "fail", success: false });
  }
};

exports.updateCommand = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return invalidId(res);
  try {
    const updates = pickEditable(req.body);
    const updated = await Commands.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { returnDocument: "after", runValidators: true }
    );
    if (!updated) {
      return res.status(404).json({ message: "Not found", success: false });
    }
    return res.status(200).json({ message: "update", success: true, updates });
  } catch (error) {
    console.log("Error: ", error);
    return res.status(500).json({ message: "update", success: false });
  }
};

exports.deleteCommand = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return invalidId(res);
  try {
    const deleteCommand = await Commands.findByIdAndDelete(req.params.id);
    if (!deleteCommand) {
      return res.status(404).json({ message: "Not found", success: false, deleted: null });
    }
    return res.status(200).json({ message: "delete", success: true, deleted: deleteCommand });
  } catch (error) {
    console.log("Error: ", error);
    return res.status(500).json({ message: "delete", success: false });
  }
};
