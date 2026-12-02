const {
  StringSelectMenuBuilder,
  ActionRowBuilder,
  ChannelSelectMenuBuilder,
  ChannelType,
  RoleSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle
} = require('discord.js');
const { baseEmbed, EMOJIS } = require('../../utils/embeds');
const {
  setGuildSetting,
  getGuildSetting,
  setWelcomeChannel,
  getWelcomeChannel,
  setGuildFeature,
  getGuildFeature,
  toggleAutoRole,
  getAutoRoles
} = require('../../utils/database');
const { createPanel, createTicketChannel } = require('../../utils/ticket');
const config = require('../../config');

function noPermission(interaction) {
  return interaction.reply({
    embeds: [baseEmbed({ color: config.errorColor, description: `${EMOJIS.error} Tu dois être administrateur pour configurer le bot.` })],
    ephemeral: true
  });
}

function buildSetupStatusEmbed(guild) {
  const modLogs = getGuildSetting(guild.id, 'mod_logs_channel_id');
  const welcomeChannel = getWelcomeChannel(guild.id);
  const suggestChannel = getGuildFeature(guild.id, 'suggestion_channel_id');
  const xpEnabled = getGuildFeature(guild.id, 'xp_enabled');
  const autoRoles = getAutoRoles(guild.id);

  return baseEmbed({
    title: `${EMOJIS.info} Dashboard - Configuration actuelle`,
    fields: [
      { name: '📍 Salon de logs', value: modLogs ? `<#${modLogs}>` : 'Non configuré', inline: true },
      { name: '🎉 Salon de bienvenue', value: welcomeChannel ? `<#${welcomeChannel}>` : 'Non configuré', inline: true },
      { name: '💬 Salon de suggestions', value: suggestChannel ? `<#${suggestChannel}>` : 'Non configuré', inline: true },
      { name: '✨ Système XP', value: xpEnabled === 'true' ? 'Activé' : 'Désactivé', inline: true },
      { name: '🎭 Auto-rôles', value: autoRoles.length ? autoRoles.map(r => `<@&${r}>`).join(', ') : 'Aucun', inline: false }
    ]
  });
}

module.exports = {
  name: 'interactionCreate',
  async execute(interaction) {
    // --- Commandes slash ---
    if (interaction.isChatInputCommand()) {
      const command = interaction.client.commands.get(interaction.commandName);
      if (!command) return;

      try {
        await command.execute(interaction, interaction.client);
      } catch (error) {
        console.error(`Erreur lors de l'exécution de la commande ${interaction.commandName}:`, error);

        const content = 'Une erreur est survenue lors de l\'exécution de cette commande.';

        if (interaction.replied || interaction.deferred) {
          await interaction.followUp({ content, ephemeral: true });
        } else {
          await interaction.reply({ content, ephemeral: true });
        }
      }
      return;
    }

    // --- Menus déroulants (string select) ---
    if (interaction.isStringSelectMenu()) {
      if (!interaction.member.permissions.has('Administrator')) {
        return interaction.reply({ content: 'Tu dois être administrateur pour configurer le bot.', ephemeral: true });
      }

      if (interaction.customId === 'setup_main') {
        const value = interaction.values[0];

        if (value === 'logs') {
          const channelSelect = new ChannelSelectMenuBuilder()
            .setCustomId('setup_logs_channel')
            .setPlaceholder('Choisissez un salon pour les logs de modération...')
            .addChannelTypes(ChannelType.GuildText);

          await interaction.reply({
            embeds: [baseEmbed({
              title: `${EMOJIS.planet} Configuration des logs`,
              description: 'Sélectionnez le salon textuel où Nebula enregistrera les actions de modération.'
            })],
            components: [new ActionRowBuilder().addComponents(channelSelect)],
            ephemeral: true
          });
        } else if (value === 'welcome') {
          const channelSelect = new ChannelSelectMenuBuilder()
            .setCustomId('setup_welcome_channel')
            .setPlaceholder('Choisissez un salon pour les messages de bienvenue...')
            .addChannelTypes(ChannelType.GuildText);

          await interaction.reply({
            embeds: [baseEmbed({
              title: `${EMOJIS.star} Configuration bienvenue`,
              description: 'Sélectionnez le salon où les messages de bienvenue seront envoyés.'
            })],
            components: [new ActionRowBuilder().addComponents(channelSelect)],
            ephemeral: true
          });
        } else if (value === 'ticket') {
          await createPanel(interaction.channel);

          await interaction.reply({
            embeds: [baseEmbed({
              title: `${EMOJIS.success} Panel de tickets créé`,
              description: 'Le panel de tickets a été envoyé dans ce salon.'
            })],
            ephemeral: true
          });
        } else if (value === 'suggest') {
          const channelSelect = new ChannelSelectMenuBuilder()
            .setCustomId('setup_suggest_channel')
            .setPlaceholder('Choisissez un salon pour les suggestions...')
            .addChannelTypes(ChannelType.GuildText);

          await interaction.reply({
            embeds: [baseEmbed({
              title: `${EMOJIS.star} Configuration suggestions`,
              description: 'Sélectionnez le salon où les suggestions /suggest seront postées.'
            })],
            components: [new ActionRowBuilder().addComponents(channelSelect)],
            ephemeral: true
          });
        } else if (value === 'autoroles') {
          const roleSelect = new RoleSelectMenuBuilder()
            .setCustomId('setup_autoroles')
            .setPlaceholder('Choisissez un rôle auto-attribuable...')
            .setMinValues(1)
            .setMaxValues(1);

          await interaction.reply({
            embeds: [baseEmbed({
              title: `${EMOJIS.info} Auto-rôles`,
              description: 'Sélectionnez un rôle à ajouter ou retirer de la liste des auto-rôles.'
            })],
            components: [new ActionRowBuilder().addComponents(roleSelect)],
            ephemeral: true
          });
        } else if (value === 'xp') {
          const current = getGuildFeature(interaction.guildId, 'xp_enabled');
          const newValue = current === 'true' ? 'false' : 'true';
          setGuildFeature(interaction.guildId, 'xp_enabled', newValue);

          await interaction.reply({
            embeds: [baseEmbed({
              title: `${EMOJIS.success} Système XP mis à jour`,
              description: `Le système de niveaux est maintenant ${newValue === 'true' ? 'activé' : 'désactivé'}.`
            })],
            ephemeral: true
          });
        } else if (value === 'status') {
          await interaction.reply({
            embeds: [buildSetupStatusEmbed(interaction.guild)],
            ephemeral: true
          });
        } else if (value === 'close') {
          await interaction.message.delete().catch(() => {});
          await interaction.reply({ content: 'Panneau fermé.', ephemeral: true });
        }
      }
      return;
    }

    if (interaction.customId === 'setup_autoroles') {
      const role = interaction.values[0];
      const added = toggleAutoRole(interaction.guildId, role);
      await interaction.reply({
        embeds: [baseEmbed({
          title: added ? `${EMOJIS.success} Auto-rôle ajouté` : `${EMOJIS.success} Auto-rôle retiré`,
          description: `<@&${role}> est maintenant ${added ? 'auto-attribuable' : 'retiré des auto-rôles'}.`
        })],
        ephemeral: true
      });
      return;
    }

    // --- Sélection de salon (channel select) ---
    if (interaction.isChannelSelectMenu()) {
      if (!interaction.member.permissions.has('Administrator')) {
        return interaction.reply({ content: 'Tu dois être administrateur pour configurer le bot.', ephemeral: true });
      }

      if (interaction.customId === 'setup_logs_channel') {
        const channelId = interaction.values[0];
        setGuildSetting(interaction.guildId, 'mod_logs_channel_id', channelId);

        await interaction.reply({
          embeds: [baseEmbed({
            title: `${EMOJIS.success} Salon de logs configuré`,
            description: `<#${channelId}> est maintenant le salon de logs de modération.`
          })],
          ephemeral: true
        });
      }

      if (interaction.customId === 'setup_welcome_channel') {
        const channelId = interaction.values[0];
        setWelcomeChannel(interaction.guildId, channelId);

        await interaction.reply({
          embeds: [baseEmbed({
            title: `${EMOJIS.success} Salon de bienvenue configuré`,
            description: `<#${channelId}> est maintenant le salon de bienvenue.`
          })],
          ephemeral: true
        });
      }

      if (interaction.customId === 'setup_suggest_channel') {
        const channelId = interaction.values[0];
        setGuildFeature(interaction.guildId, 'suggestion_channel_id', channelId);

        await interaction.reply({
          embeds: [baseEmbed({
            title: `${EMOJIS.success} Salon de suggestions configuré`,
            description: `<#${channelId}> est maintenant le salon pour la commande /suggest.`
          })],
          ephemeral: true
        });
      }
      return;
    }

    // --- Boutons (ticket et suggestions) ---
    if (interaction.isButton()) {
      if (interaction.customId.startsWith('ticket_')) {
        const category = interaction.customId.replace('ticket_', '');
        await createTicketChannel(interaction.guild, interaction.user, category, interaction);
      }

      if (interaction.customId.startsWith('suggest_')) {
        if (!interaction.member.permissions.has('ManageMessages')) {
          return interaction.reply({ content: 'Tu dois pouvoir gérer les messages pour modérer une suggestion.', ephemeral: true });
        }

        const parts = interaction.customId.split('_');
        const action = parts[1]; // approve, reject, pending
        const messageId = parts[2];

        const statusMap = { approve: 'approved', reject: 'rejected', pending: 'pending' };
        const status = statusMap[action];

        try {
          const msg = await interaction.channel.messages.fetch(messageId);
          if (msg) {
            // Mettre à jour l'embed de la suggestion
            const embed = msg.embeds[0];
            const statusEmoji = { approved: '✅', rejected: '❌', pending: '⏳' }[status];
            const statusColor = { approved: 0x16a34a, rejected: 0xdc2626, pending: 0xf59e0b }[status];

            embed.setColor(statusColor);
            embed.setTitle(`${statusEmoji} Suggestion ${status === 'pending' ? 'en attente' : status === 'approved' ? 'acceptée' : 'refusée'}`);
            embed.addFields({ name: '🛡️ Statut', value: `Par ${interaction.user.tag}`, inline: true });

            await msg.edit({ embeds: [embed] });
          }
        } catch (err) {
          // Message introuvable
        }

        await interaction.reply({
          embeds: [baseEmbed({
            title: `${EMOJIS.success} Suggestion mise à jour`,
            description: `Statut changé en : ${status}.`
          })],
          ephemeral: true
        });
      }
      return;
    }
  }
};
