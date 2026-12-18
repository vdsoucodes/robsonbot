const soundboard = require("../../soundboard");

module.exports = async (interaction) => {
  if (interaction.isButton()) await soundboard.handleButton(interaction);
};
