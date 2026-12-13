module.exports = async (msg) => {
  return msg.channel.send(`Currently in ${msg.client.guilds.cache.size} servers`);
};
