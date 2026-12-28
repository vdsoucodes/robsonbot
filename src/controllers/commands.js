const mongoose = require("mongoose");
const Commands = require("../models/command");
const fs = require("fs");
const {
  DEFAULT_SETTINGS,
  applySettings,
  findLocalAudio,
  findSource,
  hasLocalAudio,
  readSettings,
  removeAudio,
  renameAudio,
  saveUploadedAudio,
} = require("../audio/files");

const PUBLIC_FIELDS = "command cmdReturn image count audioYt audioSettings createdBy createdAt";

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
    // People often type the "!" they use in Discord: "!oi" is saved as "oi", since the bot
    // already reads the name after the "!" (otherwise it would need "!!oi").
    const name = typeof body.command === "string" ? body.command.trim().replace(/^!+/, "") : "";
    // The bot reads "!name" up to the first space, and audios/ files are named after it.
    if (!name || name.length > MAX_NAME_LENGTH || /[\s\\/]/.test(name) || name.startsWith(".")) {
      return {
        error: `command must be 1 to ${MAX_NAME_LENGTH} characters (not counting the "!"), without spaces, slashes or a leading dot`,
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

// hasAudio: whether the command has an audio file in audios/ (uploaded or downloaded).
// createdAt: most old commands have none; their id holds the time they were created.
const withAudioFlag = (command) => ({
  ...command,
  createdAt: command.createdAt || (command._id && command._id.getTimestamp && command._id.getTimestamp()),
  hasAudio: hasLocalAudio(command.command),
});

const notFound = (res) => res.status(404).json({ message: "Not found", success: false });

const badRequest = (res, message) => res.status(400).json({ message, success: false });

const nameTaken = (res) =>
  res.status(409).json({ message: "A command with this name already exists", success: false });

const invalidId = (res) =>
  res.status(400).json({ message: "Invalid id", success: false });

// ---------- Used by the bot ----------
exports.getOneCommand = (command) => Commands.findOne({ command: String(command) });

// A to Z, with accents and case sorted the Portuguese way (é next to e, not after z).
const BY_NAME = { locale: "pt", strength: 1 };

exports.listCommands = () => Commands.find().select(PUBLIC_FIELDS).collation(BY_NAME).sort({ command: 1 });

/** Commands with an audio: a YouTube link or a file in audios/ (uploaded through the API). */
exports.listAudioCommands = async () => {
  const commands = await Commands.find().select("command audioYt").collation(BY_NAME).sort({ command: 1 });
  return commands.filter((cmd) => cmd.audioYt || hasLocalAudio(cmd.command));
};

exports.incrementCount = (command) =>
  Commands.findOneAndUpdate({ command }, { $inc: { count: 1 } }, { returnDocument: "after" });

// ---------- API handlers ----------
exports.getCommands = async (req, res) => {
  try {
    const commands = (await exports.listCommands().lean()).map(withAudioFlag);
    return res.status(200).json({ Total: commands.length, commands });
  } catch (error) {
    console.log("Error: ", error);
    return res.status(500).json({ success: false, message: "Failed to list commands" });
  }
};

exports.getCommandById = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return invalidId(res);
  try {
    const command = await Commands.findById(req.params.id).select(PUBLIC_FIELDS).lean();
    if (!command) return res.status(404).json({ message: "Not found", success: false });
    return res.status(200).json(withAudioFlag(command));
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
      createdBy: req.userData.username,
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
    // The document before the update, to rename its audio file if the name changes.
    const previous = await Commands.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { returnDocument: "before", runValidators: true }
    );
    if (!previous) return notFound(res);
    if (updates.command && updates.command !== previous.command) {
      await renameAudio(previous.command, updates.command);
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
    await removeAudio(deleteCommand.command);
    return res.status(200).json({ message: "delete", success: true, deleted: deleteCommand });
  } catch (error) {
    console.log("Error: ", error);
    return res.status(500).json({ message: "delete", success: false });
  }
};

// ---------- Audio files ----------
const findCommandForAudio = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    invalidId(res);
    return null;
  }
  const command = await Commands.findById(req.params.id).select("command").lean();
  if (!command) notFound(res);
  return command;
};

const sendAudioFile = (res, file) => {
  const type = /\.(opus|ogg)$/.test(file) ? "audio/ogg" : undefined;
  return res.sendFile(file, { headers: type ? { "Content-Type": type } : {}, maxAge: 0 });
};

/** Streams the command's audio file, so the web page can play it. */
exports.getAudio = async (req, res) => {
  try {
    const command = await findCommandForAudio(req, res);
    if (!command) return;
    const file = findLocalAudio(command.command);
    if (!file) return notFound(res);
    return sendAudioFile(res, file);
  } catch (error) {
    console.log("Error: ", error);
    return res.status(500).json({ success: false, message: "Failed to get audio" });
  }
};

/** Streams the original the audio is cut from, so the web page can pick start and end. */
exports.getAudioSource = async (req, res) => {
  try {
    const command = await findCommandForAudio(req, res);
    if (!command) return;
    const file = findSource(command.command);
    if (!file) return notFound(res);
    return sendAudioFile(res, file);
  } catch (error) {
    console.log("Error: ", error);
    return res.status(500).json({ success: false, message: "Failed to get audio" });
  }
};

/** Cuts the audio again with new settings: { start, end, gain, normalize }. */
exports.updateAudioSettings = async (req, res) => {
  try {
    const { settings, error } = readSettings(req.body);
    if (error) return badRequest(res, error);
    const command = await findCommandForAudio(req, res);
    if (!command) return;
    if (!(await applySettings(command.command, settings))) return notFound(res);
    await Commands.updateOne({ _id: command._id }, { $set: { audioSettings: settings } });
    return res.status(200).json({ message: "Audio updated", success: true, audioSettings: settings });
  } catch (error) {
    if (error.code === "NOT_AUDIO") {
      console.log("Audio edit failed:", error.message);
      return badRequest(res, "The audio could not be cut with these settings");
    }
    console.log("Error: ", error);
    return res.status(500).json({ success: false, message: "Failed to update audio" });
  }
};

/** Receives an audio file (multipart field "audio"), converts it to Opus and stores it. */
exports.uploadAudio = async (req, res) => {
  const upload = req.file;
  try {
    if (!upload) return badRequest(res, 'Send the audio file in the "audio" field');
    const command = await findCommandForAudio(req, res);
    if (!command) return;
    await saveUploadedAudio(command.command, upload.path, DEFAULT_SETTINGS);
    await Commands.updateOne({ _id: command._id }, { $set: { audioSettings: DEFAULT_SETTINGS } });
    return res
      .status(200)
      .json({ message: "Audio saved", success: true, hasAudio: true, audioSettings: DEFAULT_SETTINGS });
  } catch (error) {
    if (error.code === "NOT_AUDIO") {
      console.log("Rejected upload:", error.message);
      return badRequest(res, "This file has no audio that could be read");
    }
    console.log("Error: ", error);
    return res.status(500).json({ success: false, message: "Failed to save audio" });
  } finally {
    if (upload) fs.promises.rm(upload.path, { force: true }).catch(() => {});
  }
};

/** Deletes the command's audio file (its YouTube link, if any, stays). */
exports.deleteAudio = async (req, res) => {
  try {
    const command = await findCommandForAudio(req, res);
    if (!command) return;
    if (!(await removeAudio(command.command))) return notFound(res);
    await Commands.updateOne({ _id: command._id }, { $unset: { audioSettings: 1 } });
    return res.status(200).json({ message: "Audio deleted", success: true, hasAudio: false });
  } catch (error) {
    console.log("Error: ", error);
    return res.status(500).json({ success: false, message: "Failed to delete audio" });
  }
};
