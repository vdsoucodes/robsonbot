const WELCOME_CHANNEL_ID = process.env.WELCOME_CHANNEL_ID || "595427039830605845";

module.exports = async (member) => {
  const channel = member.guild.channels.cache.get(WELCOME_CHANNEL_ID);
  if (!channel || !channel.isTextBased()) return;
  await channel.send({
    content: `Bem-vindo(a), ${member}! Isso aqui tá uma loucura, né?`,
    files: [
      "https://media.tenor.com/images/799ed0a2c8870ebcceee8f61742a129d/tenor.gif",
    ],
  });
};
