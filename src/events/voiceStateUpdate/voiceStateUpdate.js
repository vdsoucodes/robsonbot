const audio = require("../../audio/player");

// Joke: when someone joins the joke voice channel, the bot joins, plays an audio and leaves.
module.exports = async (oldState, newState) => {
  const jokeChannelId = process.env.JOKE_CHANNEL_ID;
  if (!jokeChannelId || !process.env.JOKE) return;
  if (newState.member?.user.bot) return; // ignore the bot's own voice updates
  if (newState.channelId !== jokeChannelId) return;
  if (oldState.channelId === newState.channelId) return; // mute/deafen etc., not a join

  await audio.playYoutube(newState.channel, process.env.JOKE, { leaveWhenDone: true });
};
