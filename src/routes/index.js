const express = require("express");
const router = express.Router();
const commands = require("./commands")
const users = require("./users")

router.get("/app", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Hello, world! 🤖️",
  });
});
router.use("/app/commands/", commands);
router.use("/app/users/", users);


module.exports = router;
