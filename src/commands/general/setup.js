const {
  SlashCommandBuilder,
  StringSelectMenuBuilder,
  ActionRowBuilder
} = require('discord.js');
const { baseEmbed, EMOJIS, THEME, DIVIDER } = require('../../utils/embeds');
const config = require('../../config');

function noPermission(interaction) {
  return interaction.reply({
    embeds: [baseEmbed({ color: config.errorColor, description: `${EMOJIS.error} Tu dois être administrateur pour configurer le bot.` })],
    ephemeral: true
  });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setup')
    .setDescription('Ouvre le panneau de configuration/dashboard de Nebula.'),
  async execute(interaction) {
    if (!interaction.memberPermissions?.has('Administrator')) return noPermission(interaction);

    const select = new StringSelectMenuBuilder()
      .setCustomId('setup_main')
      .setPlaceholder('✦ Choisir une section du dashboard...')
      .addOptions([
        {
          label: 'Salon de logs',
          description: 'Définir le salon des logs de modération',
          value: 'logs',
          emoji: '📋'
        },
        {
          label: 'Salon de bienvenue',
          description: 'Configurer le système de bienvenue',
          value: 'welcome',
          emoji: '🎉'
        },
        {
          label: 'Panel de tickets',
          description: 'Créer le panel de tickets avec boutons',
          value: 'ticket',
          emoji: '🎫'
        },
        {
          label: 'Salon de suggestions',
          description: 'Définir le salon pour /suggest',
          value: 'suggest',
          emoji: '💬'
        },
        {
          label: 'Auto-rôles',
          description: 'Gérer les rôles auto-attribuables',
          value: 'autoroles',
          emoji: '🎭'
        },
        {
          label: 'Panel de rôles',
          description: 'Publier le menu où les membres choisissent leurs rôles',
          value: 'roles',
          emoji: '🎭'
        },
        {
          label: 'Système XP / Niveaux',
          description: 'Activer ou désactiver le système de niveaux',
          value: 'xp',
          emoji: '✨'
        },
        {
          label: 'Configuration actuelle',
          description: 'Voir le dashboard complet du serveur',
          value: 'status',
          emoji: '📊'
        },
        {
          label: 'Fermer',
          description: 'Fermer ce panneau de configuration',
          value: 'close',
          emoji: '✖️'
        }
      ]);

    const row = new ActionRowBuilder().addComponents(select);

    const embed = baseEmbed({
      color: THEME.accent,
      author: {
        name: 'Nebula • Dashboard',
        iconURL: interaction.client.user.displayAvatarURL({ dynamic: true })
      },
      title: `${EMOJIS.galaxy}  Centre de configuration`,
      description: [
        `${EMOJIS.sparkle} Bienvenue dans le **dashboard** de Nebula.`,
        '',
        '> Gardienne des galaxies, protectrice du serveur.',
        '> Configure ici tout ce dont ta communauté a besoin.',
        '',
        DIVIDER,
        `${EMOJIS.gear} **Sections disponibles**`,
        `${EMOJIS.dot} Logs de modération`,
        `${EMOJIS.dot} Bienvenue des nouveaux membres`,
        `${EMOJIS.dot} Support par tickets`,
        `${EMOJIS.dot} Suggestions de la communauté`,
        `${EMOJIS.dot} Rôles auto-attribuables`,
        `${EMOJIS.dot} Progression XP / Niveaux`,
        '',
        `*Sélectionne une section dans le menu ci-dessous.*`
      ].join('\n'),
      fields: [
        { name: `${EMOJIS.shield} Accès`, value: '`Administrateur`', inline: true },
        { name: `${EMOJIS.planet} Serveur`, value: `\`${interaction.guild.name}\``, inline: true },
        { name: `${EMOJIS.chart} Version`, value: config.version ?? '`1.0.0`', inline: true }
      ],
      thumbnail: interaction.guild.iconURL({ dynamic: true, size: 256 }),
      footerText: 'Dashboard stellaire'
    });

    await interaction.reply({ embeds: [embed], components: [row], ephemeral: true });
  }
};
