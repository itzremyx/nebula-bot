const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed, EMOJIS, THEME, DIVIDER } = require('../../utils/embeds');
const { getTopXP, getXPRank, getXP } = require('../../utils/database');
const config = require('../../config');

const MEDALS = ['🥇', '🥈', '🥉'];

/**
 * Formate une entrée du classement.
 */
function entryLine(position, user, data, isAuthor) {
  const medal = MEDALS[position - 1] ?? `\`${String(position).padStart(2, '0')}\``;
  const name = user ? user.username : `Utilisateur inconnu`;
  const marker = isAuthor ? ' **← toi**' : '';
  return `${medal} **${name}**${marker}\n> Niveau \`${data.level}\` ${EMOJIS.dot} \`${data.xp}\` XP`;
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
          title: `${EMOJIS.warn}  Classement vide`,
          description: [
            'Personne n\'a encore gagné d\'XP sur ce serveur.',
            '',
            DIVIDER,
            `${EMOJIS.info} Le système XP doit être activé via \`/setup\` → **Système XP**.`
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
      ? `\n${DIVIDER}\n${EMOJIS.planet} **Ta position** ${EMOJIS.dot} \`#${myRank}\` ${EMOJIS.dot} Niveau \`${myXP.level}\` ${EMOJIS.dot} \`${myXP.xp}\` XP`
      : '';

    await interaction.reply({
      embeds: [baseEmbed({
        color: THEME.glow,
        author: {
          name: `Nebula • Classement`,
          iconURL: interaction.guild.iconURL({ dynamic: true, size: 128 })
        },
        title: `${EMOJIS.galaxy}  Top ${top.length} de la galaxie`,
        description: [
          `${EMOJIS.sparkle} Les membres les plus actifs de **${interaction.guild.name}**.`,
          '',
          ...lines,
          myLine
        ].join('\n'),
        thumbnail: interaction.guild.iconURL({ dynamic: true, size: 256 }),
        footerText: 'Progression galactique'
      })]
    });
  }
};
