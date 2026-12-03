const {
  SlashCommandBuilder,
  StringSelectMenuBuilder,
  ActionRowBuilder,
  PermissionFlagsBits
} = require('discord.js');
const { baseEmbed, THEME } = require('../../utils/embeds');
const config = require('../../config');
const { version } = require('../../../package.json');

function noPermission(interaction) {
  return interaction.reply({
    embeds: [baseEmbed({ color: config.errorColor, title: `❌ Tu dois être administrateur pour configurer le bot.` })],
    ephemeral: true
  });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setup')
    .setDescription('Ouvre le panneau de configuration/dashboard de Nebula.')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  async execute(interaction) {
    if (!interaction.memberPermissions?.has('Administrator')) return noPermission(interaction);

    const select = new StringSelectMenuBuilder()
      .setCustomId('setup_main')
      .setPlaceholder('Choisir une section du dashboard...')
      .addOptions([
        {
          label: 'Salon de logs',
          description: 'Définir le salon des logs de modération',
          value: 'logs',
        },
        {
          label: 'Salon de bienvenue',
          description: 'Configurer le système de bienvenue',
          value: 'welcome',
        },
        {
          label: 'Panel de tickets',
          description: 'Créer le panel de tickets avec boutons',
          value: 'ticket',
        },
        {
          label: 'Salon de suggestions',
          description: 'Définir le salon pour /suggest',
          value: 'suggest',
        },
        {
          label: 'Auto-rôles',
          description: 'Gérer les rôles auto-attribuables',
          value: 'autoroles',
        },
        {
          label: 'Panel de rôles',
          description: 'Publier le menu où les membres choisissent leurs rôles',
          value: 'roles',
        },
        {
          label: 'Système XP / Niveaux',
          description: 'Activer ou désactiver le système de niveaux',
          value: 'xp',
        },
        {
          label: 'Configuration actuelle',
          description: 'Voir le dashboard complet du serveur',
          value: 'status',
        },
        {
          label: 'Fermer',
          description: 'Fermer ce panneau de configuration',
          value: 'close',
        }
      ]);

    const row = new ActionRowBuilder().addComponents(select);

    const embed = baseEmbed({
      color: THEME.accent,
      author: {
        name: 'Dashboard',
        iconURL: interaction.client.user.displayAvatarURL({ dynamic: true })
      },
      title: `Configuration`,
      description: [
        'Logs de modération, bienvenue, tickets, suggestions, auto-rôles et niveaux.',
        '',
        'Choisis une section dans le menu ci-dessous pour la modifier.',
        '',
        'La configuration actuelle est sous **Configuration actuelle**.'
      ].join('\n'),
      fields: [
        { name: `Accès`, value: '`Administrateur`', inline: true },
        { name: `Serveur`, value: `\`${interaction.guild.name}\``, inline: true },
        { name: `Version`, value: `\`${version}\``, inline: true }
      ],
      thumbnail: interaction.guild.iconURL({ dynamic: true, size: 256 }),
      footerText: 'Dashboard'
    });

    await interaction.reply({ embeds: [embed], components: [row], ephemeral: true });
  }
};
