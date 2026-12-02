const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed, EMOJIS } = require('../../../utils/embeds');
const { getXP } = require('../../../utils/database');

function xpForLevel(level) {
  return 50 * (level - 1) ** 2;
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
    const progress = Math.min(100, Math.floor(((data.xp - currentLevelXP) / (nextLevelXP - currentLevelXP)) * 100));

    const barLength = 12;
    const filled = Math.floor((progress / 100) * barLength);
    const bar = '█'.repeat(filled) + '░'.repeat(barLength - filled);

    await interaction.reply({
      embeds: [baseEmbed({
        title: `${EMOJIS.star} Niveau stellaire de ${target.username}`,
        fields: [
          { name: '⭐ Niveau', value: String(data.level), inline: true },
          { name: '✨ XP', value: `${data.xp} / ${nextLevelXP}`, inline: true },
          { name: '📊 Progression', value: `\`[${bar}]\` ${progress}%`, inline: false }
        ],
        thumbnail: target.displayAvatarURL({ dynamic: true }),
        footerText: 'Nebula • Progression galactique'
      })]
    });
  }
};
