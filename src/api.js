const express = require("express");
const cors = require("cors");
const logger = require("morgan");
const { rateLimit } = require("express-rate-limit");
const index = require("./routes/index");
const Commands = require("./models/command");
const BotStatus = require("./models/botStatus");

const app = express();
app.disable("x-powered-by");
// Behind a reverse proxy (Caddy, Cloudflare Tunnel) on the same machine or Docker network:
// trust it for the client's IP, which the rate limit below relies on.
app.set("trust proxy", "loopback, uniquelocal");
app.use(cors());
app.use(logger("dev"));
app.use(express.urlencoded({ extended: true }));
app.use(express.json({ limit: "20kb" }));

// Slows down password guessing: 10 failed logins per IP every 15 minutes.
app.use(
  "/app/users/login",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { message: "Too many login attempts, try again later", success: false },
  })
);
app.use(index);
app.get("/", (req, res) => {
  res.send("Hi 🤖 bip bop...");
});

// The bot saves its status every minute; older than this, it is considered offline.
const STATUS_MAX_AGE_MS = 2.5 * 60 * 1000;

// Public stats shown on the web page.
app.get("/app/stats", async (req, res) => {
  try {
    const [status, commands] = await Promise.all([
      BotStatus.findById("bot").lean(),
      Commands.estimatedDocumentCount(),
    ]);
    const online = Boolean(
      status?.online && status.updatedAt && Date.now() - status.updatedAt.getTime() < STATUS_MAX_AGE_MS
    );
    return res.status(200).json({
      online,
      servers: online ? status.servers : 0,
      commands,
      uptimeHours: online ? Math.floor((Date.now() - status.startedAt.getTime()) / 3600000) : 0,
    });
  } catch (error) {
    console.log("Error:", error);
    return res.status(500).json({ success: false });
  }
});

module.exports = { app };
