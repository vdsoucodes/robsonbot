const {
  EmbedBuilder,
  ButtonBuilder,
  ButtonStyle,
  ActionRowBuilder,
  ComponentType,
} = require("discord.js");

const FOOTER = "Adicione ou remova 1 ponto clicando nos botões.";

module.exports = async (msg) => {
  const opponent = msg.mentions.users.first();
  if (!opponent) {
    return msg.channel.send(
      "Por favor, use o comando !kof marcando alguém. Ex.: !kof @leticia"
    );
  }
  const player1 = msg.author.username.toUpperCase();
  const player2 = opponent.username.toUpperCase();
  let countP1 = 0;
  let countP2 = 0;

  const button = (id, label, style) =>
    new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);

  const rows = [
    new ActionRowBuilder().addComponents(
      button("p1_plus_1", `${player1} +1`, ButtonStyle.Success),
      button("p2_plus_1", `${player2} +1`, ButtonStyle.Success)
    ),
    new ActionRowBuilder().addComponents(
      button("p1_minus_1", `${player1} -1`, ButtonStyle.Danger),
      button("p2_minus_1", `${player2} -1`, ButtonStyle.Danger)
    ),
    new ActionRowBuilder().addComponents(
      button("stop", "Parar", ButtonStyle.Primary),
      button("reset", "Zerar", ButtonStyle.Secondary)
    ),
  ];

  const scoreEmbed = (footer = FOOTER) =>
    new EmbedBuilder()
      .setTitle(`${player1}: ${countP1} vs ${player2}: ${countP2}`)
      .setFooter({ text: footer });

  const startEmbed = new EmbedBuilder()
    .setTitle("Hora do combate!")
    .setDescription(`FT: ${player1} vs ${player2}`)
    .setColor("Blue")
    .setFooter({ text: FOOTER })
    .setImage(
      "https://cdn.discordapp.com/attachments/402972272870162435/860613813170077736/kofcollection.gif"
    );

  const message = await msg.channel.send({
    content: "Placar:",
    embeds: [startEmbed],
    components: rows,
  });

  const collector = message.createMessageComponentCollector({
    componentType: ComponentType.Button,
    time: 60000 * 120,
  });

  collector.on("collect", async (interaction) => {
    switch (interaction.customId) {
      case "reset":
        countP1 = 0;
        countP2 = 0;
        break;
      case "p1_plus_1":
        countP1 += 1;
        break;
      case "p1_minus_1":
        if (countP1 > 0) countP1 -= 1;
        break;
      case "p2_plus_1":
        countP2 += 1;
        break;
      case "p2_minus_1":
        if (countP2 > 0) countP2 -= 1;
        break;
      case "stop": {
        const winner =
          countP1 === countP2
            ? "ninguém venceu 🤭"
            : countP1 > countP2
            ? player1 + "🏆"
            : player2 + "🏆";
        collector.stop("stopped");
        return interaction.update({
          embeds: [scoreEmbed(`Resultado final: ${winner}`)],
          components: [],
        });
      }
      default:
        return;
    }
    await interaction.update({ embeds: [scoreEmbed()], components: rows });
  });

  // When the time runs out, remove the buttons so nobody clicks dead buttons.
  collector.on("end", async (_collected, reason) => {
    if (reason === "stopped") return;
    await message.edit({ components: [] }).catch(() => {});
  });
};
