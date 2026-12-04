const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed, THEME } = require('../../utils/embeds');
const { getTopXP, getXPRank, getXP } = require('../../utils/database');
const { formatXP } = require('../../utils/levels');
const config = require('../../config');

/**
 * Formate une entrée du classement : rang, pseudo, niveau et XP.
 */
function entryLine(position, user, data, isAuthor) {
  const rank = `\`${String(position).padStart(2, '0')}\``;
  const name = user ? user.username : 'Utilisateur inconnu';
  const marker = isAuthor ? ' · toi' : '';
  return `${rank} ${name}${marker} — niveau \`${data.level}\`, \`${formatXP(data.xp)}\` XP`;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('leaderboard')
    .setDescription('Affiche le classement XP du serveur.')
    .addIntegerOption(option =>
      option.setName('limite')
        .setDescription('Nombre de membres à afficher (1-20, défaut 10)')
        .setMinValue(1)
        .setMaxValue(20)),

  async execute(interaction) {
    const limit = interaction.options.getInteger('limite') ?? 10;
    const top = getTopXP(interaction.guildId, limit);

    if (!top.length) {
      return interaction.reply({
        embeds: [baseEmbed({
          color: config.warningColor,
          title: `Classement`,
          description: [
            'Personne n\'a encore gagné d\'XP sur ce serveur.',
            '',
            'Le système XP s\'active via `/setup` → **Système XP**.'
          ].join('\n')
        })],
        ephemeral: true
      });
    }

    // Récupérer les membres en cache, sans bloquer sur des fetch réseau lents
    const lines = top.map((entry, index) => {
      const member = interaction.guild.members.cache.get(entry.userId);
      return entryLine(index + 1, member?.user, entry, entry.userId === interaction.user.id);
    });

    const myXP = getXP(interaction.user.id, interaction.guildId);
    const myRank = myXP.xp > 0 ? getXPRank(interaction.guildId, interaction.user.id) : null;

    const inTop = top.some(e => e.userId === interaction.user.id);
    const myLine = myRank && !inTop
      ? `\nTa position : \`#${myRank}\`, niveau \`${myXP.level}\`, \`${formatXP(myXP.xp)}\` XP`
      : '';

    await interaction.reply({
      embeds: [baseEmbed({
        color: THEME.accent,
        author: {
          name: 'Classement',
          iconURL: interaction.guild.iconURL({ dynamic: true, size: 128 })
        },
        title: interaction.guild.name,
        description: [
          `**${top.length}** membres, du plus actif au moins actif.`,
          '',
          ...lines,
          myLine
        ].join('\n'),
        thumbnail: interaction.guild.iconURL({ dynamic: true, size: 256 }),
        footerText: 'Niveaux'
      })]
    });
  }
};
