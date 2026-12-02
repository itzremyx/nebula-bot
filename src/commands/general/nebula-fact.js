const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed, EMOJIS } = require('../../../utils/embeds');

const FAITS = [
  'Les nébuleuses sont des nurseries cosmiques où naissent les étoiles.',
  'La nébuleuse de l\'Aigle pèse des milliers de masses solaires.',
  'Certaines nébuleuses s\'étendent sur plusieurs années-lumière.',
  'La nébuleuse d\'Orion est visible à l\'œil nu depuis la Terre.',
  'Les restes de supernovae créent des nébuleuses colorées et brillantes.',
  'Notre Soleil finira par devenir une nébuleuse planétaire.'
];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('nebula-fact')
    .setDescription('Affiche un fait aléatoire sur les nébuleuses.'),
  async execute(interaction) {
    const fait = FAITS[Math.floor(Math.random() * FAITS.length)];

    await interaction.reply({
      embeds: [baseEmbed({
        title: `${EMOJIS.galaxy} Fait nébuleux`,
        description: fait,
        footerText: 'Nebula • Gardienne des galaxies'
      })]
    });
  }
};
