module.exports = async (msg) => {
  console.log(msg.guild.systemChannelId);
  return msg.channel.send("tests!!!!");
};
