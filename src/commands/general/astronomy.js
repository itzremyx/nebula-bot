const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed, EMOJIS } = require('../../../utils/embeds');

const FAITS = [
  'Il y a plus d\'étoiles dans l\'Univers observable que de grains de sable sur Terre.',
  'Une journée sur Vénus dure plus longtemps qu\'une année sur Vénus.',
  'Le soleil représente 99,86 % de la masse du système solaire.',
  'Sur Mars, le coucher de soleil est bleu.',
  'Une cuillère à café d\'une étoile à neutrons pèserait environ 6 milliards de tonnes.',
  'Il pleut des diamants sur Saturne et Jupiter.',
  'La Voie Lactée et Andromède entreront en collision dans environ 4,5 milliards d\'années.',
  'Il existe plus de 100 milliards de galaxies dans l\'Univers observable.'
];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('astronomy')
    .setDescription('Affiche un fait aléatoire sur l\'astronomie.'),
  async execute(interaction) {
    const fait = FAITS[Math.floor(Math.random() * FAITS.length)];

    await interaction.reply({
      embeds: [baseEmbed({
        title: `${EMOJIS.star} Fait d\'astronomie`,
        description: fait,
        footerText: 'Nebula • Le saviez-vous ?'
      })]
    });
  }
};
