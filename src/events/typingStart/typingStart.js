// Joke: when a specific user starts typing, the bot sends a message that disappears after 5s.
module.exports = async (typing) => {
  const userJoke = process.env.USER_JOKE;
  const userJokeMessage = process.env.USER_JOKE_MESSAGE;
  if (!userJoke || !userJokeMessage || typing.user.id !== userJoke) return;

  const message = await typing.channel.send(userJokeMessage);
  setTimeout(() => message.delete().catch(() => {}), 5000);
};
