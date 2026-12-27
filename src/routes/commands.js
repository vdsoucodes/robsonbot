const express = require("express");
const os = require("os");
const multer = require("multer");
const router = express.Router();
const commandsController = require("../controllers/commands");
// Logged-in users (admins and guests) create and edit; only admins delete.
const { checkAuth, requireAdmin } = require("../middlewares/checkAuth");

// Uploaded audio goes to a temporary file first; it is converted and moved to audios/.
const MAX_UPLOAD_MB = 10;
const upload = multer({
  dest: os.tmpdir(),
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024, files: 1, fields: 0 },
}).single("audio");

// Turns multer's errors (file too large, wrong field) into a 400 with a readable message.
const receiveAudio = (req, res, next) =>
  upload(req, res, (error) => {
    if (!error) return next();
    const message =
      error.code === "LIMIT_FILE_SIZE"
        ? `The audio file must be at most ${MAX_UPLOAD_MB} MB`
        : `Invalid upload: ${error.message}`;
    return res.status(400).json({ message, success: false });
  });

router.get("/get", commandsController.getCommands);
router.get("/getcommand/:id", commandsController.getCommandById);
router.post("/insert", checkAuth, commandsController.addCommand);
router.patch("/update/:id", checkAuth, commandsController.updateCommand);
router.delete("/delete/:id", checkAuth, requireAdmin, commandsController.deleteCommand);

router.get("/:id/audio", commandsController.getAudio);
router.put("/:id/audio", checkAuth, receiveAudio, commandsController.uploadAudio);
router.delete("/:id/audio", checkAuth, requireAdmin, commandsController.deleteAudio);
router.get("/:id/audio/source", commandsController.getAudioSource);
router.put("/:id/audio/settings", checkAuth, commandsController.updateAudioSettings);

module.exports = router;
