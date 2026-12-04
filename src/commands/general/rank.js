const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed, THEME } = require('../../utils/embeds');
const { getXP } = require('../../utils/database');
const { MAX_LEVEL, xpForLevel, progressFor, formatXP } = require('../../utils/levels');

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

    const nextLevelXP = data.level >= MAX_LEVEL ? data.xp : xpForLevel(data.level + 1);
    const progress = progressFor(data.xp, data.level);

    const barLength = 14;
    const filled = Math.round((progress / 100) * barLength);
    const bar = '▰'.repeat(filled) + '▱'.repeat(barLength - filled);
    const remaining = data.level >= MAX_LEVEL ? 0 : Math.max(0, nextLevelXP - data.xp);

    await interaction.reply({
      embeds: [baseEmbed({
        color: THEME.accent,
        author: {
          name: 'Progression',
          iconURL: target.displayAvatarURL({ dynamic: true })
        },
        title: `${target.username}`,
        description: [
          `**${rankTitle(data.level)}**`,
          '',
          `\`${bar}\` **${progress}%**`,
          '',
        ].join('\n'),
        fields: [
          { name: `Niveau`, value: `\`${data.level}\``, inline: true },
          { name: `XP`, value: `\`${formatXP(data.xp)}\` / \`${formatXP(nextLevelXP)}\``, inline: true },
          { name: `Restant`, value: data.level >= MAX_LEVEL ? '`Niveau maximum`' : `\`${formatXP(remaining)}\` XP`, inline: true }
        ],
        thumbnail: target.displayAvatarURL({ dynamic: true, size: 512 }),
        footerText: 'Niveaux'
      })]
    });
  }
};
