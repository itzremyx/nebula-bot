const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed, EMOJIS, THEME, DIVIDER } = require('../../utils/embeds');
const config = require('../../config');

const CATEGORIES = [
  {
    key: 'moderation',
    label: 'Modération',
    emoji: EMOJIS.shield,
    blurb: 'Sanctions et gestion des membres'
  },
  {
    key: 'general',
    label: 'Général',
    emoji: EMOJIS.galaxy,
    blurb: 'Support, communauté et outils'
  }
];

/**
 * Répartit les commandes chargées dans les catégories.
 */
function groupCommands(commands) {
  const groups = { moderation: [], general: [] };

  for (const command of commands.values()) {
    const name = command.data.name;

    if (command.data.default_member_permissions) {
      groups.moderation.push(name);
    } else if (['warn', 'warns', 'clearwarns', 'kick', 'ban', 'unban', 'timeout',
      'untimeout', 'purge', 'slowmode', 'addrole', 'removerole', 'stats-mod'].includes(name)) {
      groups.moderation.push(name);
    } else {
      groups.general.push(name);
    }
  }

  groups.moderation.sort();
  groups.general.sort();
  return groups;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('Affiche la liste des commandes de Nebula.'),

  async execute(interaction) {
    const groups = groupCommands(interaction.client.commands);
    const total = groups.moderation.length + groups.general.length;

    const fields = CATEGORIES.map(cat => {
      const names = groups[cat.key];
      if (!names.length) return null;

      return {
        name: `${cat.emoji}  ${cat.label}`,
        value: [
          `*${cat.blurb}*`,
          '',
          ...names.map(n => `\`/${n}\``)
        ].join('\n'),
        inline: false
      };
    }).filter(Boolean);

    const embed = baseEmbed({
      color: THEME.accent,
      author: {
        name: `Nebula • ${interaction.guild.name}`,
        iconURL: interaction.guild.iconURL({ dynamic: true, size: 128 })
      },
      title: `${EMOJIS.galaxy}  Commandes de Nebula`,
      description: [
        `${EMOJIS.sparkle} **${total}** commandes disponibles sur ce serveur.`,
        '',
        '> Utilise `/setup` pour configurer le bot.',
        '> Les commandes de modération demandent les permissions adéquates.',
        '',
        DIVIDER
      ].join('\n'),
      fields,
      thumbnail: interaction.client.user.displayAvatarURL({ dynamic: true, size: 256 }),
      footerText: 'Aide'
    });

    await interaction.reply({ embeds: [embed], ephemeral: true });
  }
};
