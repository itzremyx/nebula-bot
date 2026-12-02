const { SlashCommandBuilder, StringSelectMenuBuilder, ActionRowBuilder, ChannelSelectMenuBuilder, ChannelType, RoleSelectMenuBuilder } = require('discord.js');
const { baseEmbed, EMOJIS } = require('../../../utils/embeds');
const {
  setGuildSetting,
  getGuildSetting,
  setWelcomeChannel,
  getWelcomeChannel,
  setGuildFeature,
  getGuildFeature,
  toggleAutoRole,
  getAutoRoles
} = require('../../../utils/database');
const config = require('../../../config');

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
    if (!interaction.memberPermissions.has('Administrator')) return noPermission(interaction);

    const select = new StringSelectMenuBuilder()
      .setCustomId('setup_main')
      .setPlaceholder('Choisissez une option de configuration...')
      .addOptions([
        {
          label: '📋 Salon de logs',
          description: 'Définir le salon des logs de modération',
          value: 'logs'
        },
        {
          label: '🎉 Salon de bienvenue',
          description: 'Configurer le système de bienvenue',
          value: 'welcome'
        },
        {
          label: '🎫 Panel de tickets',
          description: 'Créer le panel de tickets avec boutons',
          value: 'ticket'
        },
        {
          label: '💬 Salon de suggestions',
          description: 'Définir le salon pour /suggest',
          value: 'suggest'
        },
        {
          label: '🎭 Auto-rôles',
          description: 'Gérer les rôles auto-attribuables',
          value: 'autoroles'
        },
        {
          label: '✨ Système XP / Niveaux',
          description: 'Activer ou désactiver le système de niveaux',
          value: 'xp'
        },
        {
          label: '📊 Configuration actuelle',
          description: 'Voir le dashboard complet du serveur',
          value: 'status'
        },
        {
          label: '❌ Fermer',
          description: 'Fermer ce panneau de configuration',
          value: 'close'
        }
      ]);

    const row = new ActionRowBuilder().addComponents(select);

    await interaction.reply({
      embeds: [baseEmbed({
        title: `${EMOJIS.galaxy} Dashboard - Nebula`,
        description:
          'Bienvenue dans le **dashboard de configuration** de Nebula, la gardienne des galaxies. '
          + 'Sélectionnez une option ci-dessous pour configurer le bot sur ce serveur.'
      })],
      components: [row],
      ephemeral: true
    });
  }
};
