const mongoose = require("mongoose");
const Commands = require("../models/command");

const PUBLIC_FIELDS = "command cmdReturn image count audioYt";

// Optional text fields and their maximum length (cmdReturn: Discord's message limit).
const TEXT_FIELDS = { image: 500, cmdReturn: 2000, audioYt: 500 };
const MAX_NAME_LENGTH = 50;

/**
 * Reads the editable fields present in the request body and checks them.
 * Returns { fields } or { error } with a message for the client.
 */
const readCommandFields = (body = {}) => {
  const has = (key) => Object.prototype.hasOwnProperty.call(body, key);
  const fields = {};

  if (has("command")) {
    const name = typeof body.command === "string" ? body.command.trim() : "";
    // The bot reads "!name" up to the first space, and audios/ files are named after it.
    if (!name || name.length > MAX_NAME_LENGTH || /[\s\\/]/.test(name) || name.startsWith(".")) {
      return {
        error: `command must be 1 to ${MAX_NAME_LENGTH} characters, without spaces, slashes or a leading dot`,
      };
    }
    fields.command = name;
  }

  for (const [key, maxLength] of Object.entries(TEXT_FIELDS)) {
    if (!has(key)) continue;
    const value = body[key] ?? "";
    if (typeof value !== "string" || value.length > maxLength) {
      return { error: `${key} must be text of at most ${maxLength} characters` };
    }
    fields[key] = value.trim();
  }

  if (has("count")) {
    const { count } = body;
    if (count !== null && !(Number.isInteger(count) && count >= 0)) {
      return { error: "count must be a whole number, 0 or more, or null" };
    }
    fields.count = count;
  }

  return { fields };
};

const badRequest = (res, message) => res.status(400).json({ message, success: false });

const nameTaken = (res) =>
  res.status(409).json({ message: "A command with this name already exists", success: false });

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
    const { fields, error } = readCommandFields(req.body);
    if (error) return badRequest(res, error);
    if (!fields.command) return badRequest(res, "command is required");
    if (await Commands.exists({ command: fields.command })) return nameTaken(res);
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
    const { fields: updates, error } = readCommandFields(req.body);
    if (error) return badRequest(res, error);
    if (
      updates.command &&
      (await Commands.exists({ command: updates.command, _id: { $ne: req.params.id } }))
    ) {
      return nameTaken(res);
    }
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
