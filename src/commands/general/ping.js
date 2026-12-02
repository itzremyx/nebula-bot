const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed, EMOJIS } = require('../../../utils/embeds');
const config = require('../../../config');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Affiche la latence du bot.'),
  async execute(interaction) {
    const wsPing = interaction.client.ws.ping;
    const msgPing = Date.now() - interaction.createdTimestamp;

    await interaction.reply({
      embeds: [baseEmbed({
        title: `${EMOJIS.planet} Pong !`,
        fields: [
          { name: '📶 Latence API', value: `${wsPing} ms`, inline: true },
          { name: '⚡ Latence message', value: `${msgPing} ms`, inline: true }
        ],
        footerText: 'Nebula • Latence stellaire'
      })]
    });
  }
};
