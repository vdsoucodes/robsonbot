const fs = require("fs");
const path = require("path");
const {
  joinVoiceChannel,
  getVoiceConnection,
  createAudioPlayer,
  createAudioResource,
  AudioPlayerStatus,
  NoSubscriberBehavior,
} = require("@discordjs/voice");

const volume = Number(process.env.VOLUME ?? 100) / 100;

// @distube/ytdl-core v5 is ESM-only, so it is loaded once with a dynamic import.
let ytdlPromise = null;
function getYtdl() {
  if (!ytdlPromise) {
    ytdlPromise = import("@distube/ytdl-core").then(({ Ytdl, parseVideoId }) => ({
      ytdl: new Ytdl(process.env.COOKIE ? { cookie: process.env.COOKIE } : {}),
      parseVideoId,
    }));
  }
  return ytdlPromise;
}

async function isValidYoutubeUrl(url) {
  const { parseVideoId } = await getYtdl();
  return Boolean(url && parseVideoId(url));
}

// One audio player per guild.
const players = new Map();
function getPlayer(guildId) {
  let player = players.get(guildId);
  if (!player) {
    player = createAudioPlayer({
      behaviors: { noSubscriber: NoSubscriberBehavior.Pause },
    });
    player.on("error", (error) => console.error("Audio player error:", error.message));
    players.set(guildId, player);
  }
  return player;
}

function join(voiceChannel) {
  const connection = joinVoiceChannel({
    channelId: voiceChannel.id,
    guildId: voiceChannel.guild.id,
    adapterCreator: voiceChannel.guild.voiceAdapterCreator,
  });
  connection.subscribe(getPlayer(voiceChannel.guild.id));
  return connection;
}

function leave(guildId) {
  const connection = getVoiceConnection(guildId);
  if (!connection) return false;
  connection.destroy();
  const player = players.get(guildId);
  if (player) player.stop(true);
  players.delete(guildId);
  return true;
}

// Local audio files, named after the command: audios/<command>.<ext> (e.g. audios/rock.opus).
const AUDIO_DIR = path.join(__dirname, "..", "..", "audios");
const AUDIO_EXTENSIONS = [".opus", ".ogg", ".mp3", ".m4a", ".webm", ".wav"];

function findLocalAudio(name) {
  if (!name || /[\\/]/.test(name) || name.startsWith(".")) return null;
  for (const ext of AUDIO_EXTENSIONS) {
    const file = path.join(AUDIO_DIR, name + ext);
    if (fs.existsSync(file)) return file;
  }
  return null;
}

/** Stops what is playing in the guild, staying in the voice channel. */
function stop(guildId) {
  const player = players.get(guildId);
  if (player) player.stop(true);
}

/**
 * Joins `voiceChannel` (if needed) and plays the audio of a YouTube video.
 * Resolves when playback finishes. With `leaveWhenDone`, leaves the channel afterwards.
 */
async function playYoutube(voiceChannel, url, options) {
  const { ytdl } = await getYtdl();
  const stream = ytdl.download(url, { quality: "highestaudio", filter: { hasAudio: true } });
  return play(voiceChannel, stream, options);
}

/** Same as playYoutube, for a local audio file (see findLocalAudio). */
function playFile(voiceChannel, file, options) {
  return play(voiceChannel, file, options);
}

function play(voiceChannel, input, { leaveWhenDone = false } = {}) {
  const guildId = voiceChannel.guild.id;
  const connection = getVoiceConnection(guildId);
  if (!connection || connection.joinConfig.channelId !== voiceChannel.id) {
    join(voiceChannel);
  }

  const resource = createAudioResource(input, { inlineVolume: true });
  resource.volume.setVolume(volume);

  const player = getPlayer(guildId);
  player.play(resource);
  console.log("audio's now playing");

  return new Promise((resolve) => {
    const done = () => {
      player.off(AudioPlayerStatus.Idle, done);
      player.off("error", done);
      console.log("audio finished");
      if (leaveWhenDone) leave(guildId);
      resolve();
    };
    player.on(AudioPlayerStatus.Idle, done);
    player.on("error", done);
  });
}

/**
 * Plays the audio of a command stored in the database: the file in audios/ named
 * after the command if there is one, otherwise its YouTube link.
 * Throws an error with code "INVALID_URL" when neither is usable.
 */
async function playCommand(voiceChannel, command, options) {
  const localFile = findLocalAudio(command.command);
  if (localFile) return playFile(voiceChannel, localFile, options);
  if (!(await isValidYoutubeUrl(command.audioYt))) {
    const error = new Error(`not a valid URL: ${command.audioYt}`);
    error.code = "INVALID_URL";
    throw error;
  }
  return playYoutube(voiceChannel, command.audioYt, options);
}

// File name (in audios/) for the voice-channel joke audio (JOKE in .env).
const JOKE_AUDIO = "_joke";

/** Plays the voice-channel joke: audios/_joke.<ext> if there is one, otherwise the JOKE URL. */
function playJoke(voiceChannel, options) {
  const localFile = findLocalAudio(JOKE_AUDIO);
  if (localFile) return playFile(voiceChannel, localFile, options);
  return playYoutube(voiceChannel, process.env.JOKE, options);
}

module.exports = {
  join,
  leave,
  stop,
  playYoutube,
  playFile,
  playCommand,
  playJoke,
  findLocalAudio,
  AUDIO_DIR,
  JOKE_AUDIO,
  isValidYoutubeUrl,
};
