const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed, EMOJIS, THEME, DIVIDER } = require('../../utils/embeds');
const { getXP } = require('../../utils/database');

function xpForLevel(level) {
  return 50 * (level - 1) ** 2;
}

const TITLES = [
  { min: 1, name: 'Poussière d\'étoile' },
  { min: 5, name: 'Explorateur orbital' },
  { min: 10, name: 'Pilote de comète' },
  { min: 20, name: 'Gardien d\'astéroïdes' },
  { min: 35, name: 'Seigneur stellaire' },
  { min: 50, name: 'Légende galactique' }
];

function rankTitle(level) {
  return TITLES.filter(t => level >= t.min).pop().name;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('rank')
    .setDescription('Affiche ton niveau et ton XP.')
    .addUserOption(option =>
      option.setName('membre').setDescription('Le membre dont voir le niveau')),
  async execute(interaction) {
    const target = interaction.options.getUser('membre') || interaction.user;
    const data = getXP(target.id, interaction.guildId);

    const currentLevelXP = xpForLevel(data.level);
    const nextLevelXP = xpForLevel(data.level + 1);
    const span = nextLevelXP - currentLevelXP;
    const progress = span > 0
      ? Math.min(100, Math.max(0, Math.floor(((data.xp - currentLevelXP) / span) * 100)))
      : 100;

    const barLength = 14;
    const filled = Math.round((progress / 100) * barLength);
    const bar = '▰'.repeat(filled) + '▱'.repeat(barLength - filled);
    const remaining = Math.max(0, nextLevelXP - data.xp);

    await interaction.reply({
      embeds: [baseEmbed({
        color: THEME.glow,
        author: {
          name: `Nebula • Progression`,
          iconURL: target.displayAvatarURL({ dynamic: true })
        },
        title: `${EMOJIS.sparkle}  ${target.username}`,
        description: [
          `**${rankTitle(data.level)}**`,
          '',
          `\`${bar}\` **${progress}%**`,
          '',
          DIVIDER
        ].join('\n'),
        fields: [
          { name: `${EMOJIS.star} Niveau`, value: `\`${data.level}\``, inline: true },
          { name: `${EMOJIS.comet} XP`, value: `\`${data.xp}\` / \`${nextLevelXP}\``, inline: true },
          { name: `${EMOJIS.moon} Restant`, value: `\`${remaining}\` XP`, inline: true }
        ],
        thumbnail: target.displayAvatarURL({ dynamic: true, size: 512 }),
        footerText: 'Progression galactique'
      })]
    });
  }
};
