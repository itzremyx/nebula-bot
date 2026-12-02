const {
  EmbedBuilder,
  ActionRowBuilder,
  ChannelSelectMenuBuilder,
  ChannelType,
  RoleSelectMenuBuilder
} = require('discord.js');
const { baseEmbed, EMOJIS, THEME, DIVIDER } = require('../utils/embeds');
const {
  setGuildSetting,
  getGuildSetting,
  setWelcomeChannel,
  getWelcomeChannel,
  setGuildFeature,
  getGuildFeature,
  toggleAutoRole,
  getAutoRoles,
  updateSuggestionStatus
} = require('../utils/database');
const { createPanel, createTicketChannel } = require('../utils/ticket');
const { publishRolesPanel, resolveAutoRoles, handleRolesInteraction } = require('../utils/roles');
const { handleHelpInteraction, CUSTOM_ID: HELP_CUSTOM_ID } = require('../utils/help');
const config = require('../config');

function noPermission(interaction) {
  return interaction.reply({
    embeds: [baseEmbed({ color: config.errorColor, description: `${EMOJIS.error} Tu dois être administrateur pour configurer le bot.` })],
    ephemeral: true
  });
}

const ON = `${EMOJIS.success} Activé`;
const OFF = `${EMOJIS.error} Désactivé`;

function statusLine(value, fallback = 'Non configuré') {
  return value ? `\`\`\`${value}\`\`\`` : `*${fallback}*`;
}

function buildSetupStatusEmbed(guild) {
  const modLogs = getGuildSetting(guild.id, 'mod_logs_channel_id');
  const welcomeChannel = getWelcomeChannel(guild.id);
  const suggestChannel = getGuildFeature(guild.id, 'suggestion_channel_id');
  const xpEnabled = getGuildFeature(guild.id, 'xp_enabled');
  const autoRoles = getAutoRoles(guild.id);

  const filled = [modLogs, welcomeChannel, suggestChannel].filter(Boolean).length
    + (xpEnabled === 'true' ? 1 : 0)
    + (autoRoles.length ? 1 : 0);

  return baseEmbed({
    color: THEME.accent,
    author: { name: 'Nebula • Dashboard', iconURL: guild.client.user.displayAvatarURL({ dynamic: true }) },
    title: `${EMOJIS.chart}  Configuration du serveur`,
    description: [
      `${EMOJIS.sparkle} État des modules de Nebula sur **${guild.name}**.`,
      '',
      DIVIDER
    ].join('\n'),
    fields: [
      {
        name: `${EMOJIS.lock} Logs de modération`,
        value: statusLine(modLogs ? `<#${modLogs}>` : null),
        inline: true
      },
      {
        name: `${EMOJIS.wave} Bienvenue`,
        value: statusLine(welcomeChannel ? `<#${welcomeChannel}>` : null),
        inline: true
      },
      {
        name: `${EMOJIS.star} Suggestions`,
        value: statusLine(suggestChannel ? `<#${suggestChannel}>` : null),
        inline: true
      },
      {
        name: `${EMOJIS.sparkle} Progression XP`,
        value: xpEnabled === 'true' ? ON : OFF,
        inline: true
      },
      {
        name: `${EMOJIS.shield} Auto-rôles`,
        value: autoRoles.length ? autoRoles.map(r => `<@&${r}>`).join('\n') : '*Aucun rôle configuré*',
        inline: true
      },
      {
        name: `${EMOJIS.chart} Modules actifs`,
        value: `\`${filled}/5\` configurés`,
        inline: true
      }
    ],
    thumbnail: guild.iconURL({ dynamic: true, size: 256 }),
    footerText: `Dashboard • ${guild.name}`
  });
}

/**
 * Petit embed d'aide affiché avant un sélecteur (salon, rôle...).
 */
function selectorEmbed(emoji, title, description) {
  return baseEmbed({
    color: THEME.accent,
    title: `${emoji}  ${title}`,
    description: [description, '', DIVIDER].join('\n')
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
      if (interaction.customId === 'roles_toggle_select') {
        await handleRolesInteraction(interaction);
        return;
      }

      if (interaction.customId === HELP_CUSTOM_ID) {
        await handleHelpInteraction(interaction);
        return;
      }

      if (!interaction.memberPermissions?.has('Administrator')) return noPermission(interaction);

      if (interaction.customId === 'setup_main') {
        const value = interaction.values[0];

        if (value === 'logs') {
          const channelSelect = new ChannelSelectMenuBuilder()
            .setCustomId('setup_logs_channel')
            .setPlaceholder('✦ Choisir le salon des logs de modération...')
            .addChannelTypes(ChannelType.GuildText);

          await interaction.reply({
            embeds: [selectorEmbed(EMOJIS.lock, 'Logs de modération',
              'Sélectionne le salon textuel où Nebula consignera chaque action de modération.')],
            components: [new ActionRowBuilder().addComponents(channelSelect)],
            ephemeral: true
          });
        } else if (value === 'welcome') {
          const channelSelect = new ChannelSelectMenuBuilder()
            .setCustomId('setup_welcome_channel')
            .setPlaceholder('✦ Choisir le salon de bienvenue...')
            .addChannelTypes(ChannelType.GuildText);

          await interaction.reply({
            embeds: [selectorEmbed(EMOJIS.wave, 'Bienvenue',
              'Sélectionne le salon où les nouveaux membres seront accueillis sous les étoiles.')],
            components: [new ActionRowBuilder().addComponents(channelSelect)],
            ephemeral: true
          });
        } else if (value === 'ticket') {
          await createPanel(interaction.channel);

          await interaction.reply({
            embeds: [baseEmbed({
              color: config.successColor,
              title: `${EMOJIS.success}  Panel de tickets déployé`,
              description: `Le centre de support a été publié dans <#${interaction.channelId}>.\n\n${DIVIDER}\n${EMOJIS.ticket} Les membres peuvent désormais ouvrir un ticket en un clic.`
            })],
            ephemeral: true
          });
        } else if (value === 'suggest') {
          const channelSelect = new ChannelSelectMenuBuilder()
            .setCustomId('setup_suggest_channel')
            .setPlaceholder('✦ Choisir le salon des suggestions...')
            .addChannelTypes(ChannelType.GuildText);

          await interaction.reply({
            embeds: [selectorEmbed(EMOJIS.star, 'Suggestions',
              'Sélectionne le salon où la commande /suggest publiera les idées de la communauté.')],
            components: [new ActionRowBuilder().addComponents(channelSelect)],
            ephemeral: true
          });
        } else if (value === 'autoroles') {
          const roleSelect = new RoleSelectMenuBuilder()
            .setCustomId('setup_autoroles')
            .setPlaceholder('✦ Choisir un rôle auto-attribuable...')
            .setMinValues(1)
            .setMaxValues(1);

          await interaction.reply({
            embeds: [selectorEmbed(EMOJIS.shield, 'Auto-rôles',
              'Sélectionne un rôle pour l\'ajouter ou le retirer de la liste des auto-rôles.')],
            components: [new ActionRowBuilder().addComponents(roleSelect)],
            ephemeral: true
          });
        } else if (value === 'roles') {
          const roleIds = getAutoRoles(interaction.guildId);
          const roles = resolveAutoRoles(interaction.guild, roleIds);

          if (!roles.length) {
            await interaction.reply({
              embeds: [baseEmbed({
                color: config.warningColor,
                title: `${EMOJIS.warn}  Aucun auto-rôle configuré`,
                description: [
                  'Ajoute d\'abord au moins un rôle via **Auto-rôles**, puis republie le panel.',
                  '',
                  DIVIDER,
                  `${EMOJIS.info} Les membres ne peuvent choisir que des rôles marqués auto-attribuables.`
                ].join('\n')
              })],
              ephemeral: true
            });
            return;
          }

          const messageId = await publishRolesPanel(interaction.channel, interaction.guild, roles);

          await interaction.reply({
            embeds: [baseEmbed({
              color: config.successColor,
              title: `${EMOJIS.success}  Panel de rôles publié`,
              description: [
                `Le menu de rôles est disponible dans <#${interaction.channelId}>.`,
                '',
                DIVIDER,
                `${EMOJIS.shield} **${roles.length}** rôle(s) proposés`,
                `${EMOJIS.dot} Message \`${messageId}\``
              ].join('\n')
            })],
            ephemeral: true
          });
        } else if (value === 'xp') {
          const current = getGuildFeature(interaction.guildId, 'xp_enabled');
          const newValue = current === 'true' ? 'false' : 'true';
          setGuildFeature(interaction.guildId, 'xp_enabled', newValue);
          const enabled = newValue === 'true';

          await interaction.reply({
            embeds: [baseEmbed({
              color: enabled ? config.successColor : config.errorColor,
              title: `${enabled ? EMOJIS.success : EMOJIS.error}  Progression XP ${enabled ? 'activée' : 'désactivée'}`,
              description: [
                enabled
                  ? 'Les membres gagnent désormais de l\'XP en discutant.'
                  : 'Les membres ne gagnent plus d\'XP en discutant.',
                '',
                DIVIDER,
                `${EMOJIS.info} Consulte ta progression avec \`/rank\`.`
              ].join('\n')
            })],
            ephemeral: true
          });
        } else if (value === 'status') {
          await interaction.reply({
            embeds: [buildSetupStatusEmbed(interaction.guild)],
            ephemeral: true
          });
        } else if (value === 'close') {
          await interaction.update({
            embeds: [baseEmbed({
              color: THEME.deep,
              title: `${EMOJIS.moon}  Dashboard fermé`,
              description: `À la prochaine, ${interaction.user.username}.`
            })],
            components: []
          });
        }
      }
      return;
    }

    // --- Sélection de rôle (role select) ---
    if (interaction.isRoleSelectMenu()) {
      if (!interaction.memberPermissions?.has('Administrator')) return noPermission(interaction);

      if (interaction.customId === 'setup_autoroles') {
        const roleId = interaction.values[0];
        const role = interaction.guild.roles.cache.get(roleId);
        const added = toggleAutoRole(interaction.guildId, roleId);

        const me = interaction.guild.members.me;
        const warning = added && role && me.roles.highest.position <= role.position
          ? `\n\n${EMOJIS.warn} **Attention :** ce rôle est au-dessus du mien dans la hiérarchie, je ne pourrai pas l'attribuer.`
          : '';

        await interaction.reply({
          embeds: [baseEmbed({
            color: added ? config.successColor : config.warningColor,
            title: added ? `${EMOJIS.success}  Auto-rôle ajouté` : `${EMOJIS.success}  Auto-rôle retiré`,
            description: [
              added
                ? `<@&${roleId}> est désormais **auto-attribuable**.`
                : `<@&${roleId}> a été **retiré** des auto-rôles.`,
              '',
              DIVIDER,
              added
                ? `${EMOJIS.info} Publie le menu avec \`/setup\` → **Panel de rôles**.`
                : `${EMOJIS.info} Il n'apparaîtra plus dans le panel.`,
              warning
            ].join('\n')
          })],
          ephemeral: true
        });
      }
      return;
    }

    // --- Sélection de salon (channel select) ---
    if (interaction.isChannelSelectMenu()) {
      if (!interaction.memberPermissions?.has('Administrator')) return noPermission(interaction);

      const channelId = interaction.values[0];

      const confirmations = {
        setup_logs_channel: {
          title: 'Logs de modération',
          emoji: EMOJIS.lock,
          body: `Chaque sanction sera désormais consignée dans <#${channelId}>.`
        },
        setup_welcome_channel: {
          title: 'Bienvenue',
          emoji: EMOJIS.wave,
          body: `Les nouveaux membres seront accueillis dans <#${channelId}>.`
        },
        setup_suggest_channel: {
          title: 'Suggestions',
          emoji: EMOJIS.star,
          body: `La commande /suggest publiera les idées dans <#${channelId}>.`
        }
      };

      const conf = confirmations[interaction.customId];
      if (!conf) return;

      if (interaction.customId === 'setup_logs_channel') {
        setGuildSetting(interaction.guildId, 'mod_logs_channel_id', channelId);
      } else if (interaction.customId === 'setup_welcome_channel') {
        setWelcomeChannel(interaction.guildId, channelId);
      } else if (interaction.customId === 'setup_suggest_channel') {
        setGuildFeature(interaction.guildId, 'suggestion_channel_id', channelId);
      }

      await interaction.reply({
        embeds: [baseEmbed({
          color: config.successColor,
          title: `${EMOJIS.success}  ${conf.title} configuré`,
          description: [
            conf.body,
            '',
            DIVIDER,
            `${EMOJIS.planet} ${channelId ? `Salon ${EMOJIS.dot} <#${channelId}>` : ''}`
          ].join('\n')
        })],
        ephemeral: true
      });
      return;
    }

    // --- Boutons (ticket et suggestions) ---
    if (interaction.isButton()) {
      if (interaction.customId.startsWith('roles_toggle')) {
        await handleRolesInteraction(interaction);
        return;
      }
      if (interaction.customId.startsWith('ticket_')) {
        const category = interaction.customId.replace('ticket_', '');
        await createTicketChannel(interaction.guild, interaction.user, category, interaction);
      }

      if (interaction.customId.startsWith('suggest_')) {
        if (!interaction.memberPermissions?.has('ManageMessages')) {
          return interaction.reply({
            embeds: [baseEmbed({
              color: config.errorColor,
              description: `${EMOJIS.error} Tu dois pouvoir gérer les messages pour modérer une suggestion.`
            })],
            ephemeral: true
          });
        }

        const [, action, messageId] = interaction.customId.split('_');

        const STATUSES = {
          approve: { label: 'Acceptée', emoji: '✅', color: config.successColor },
          reject: { label: 'Refusée', emoji: '❌', color: config.errorColor }
        };
        const status = STATUSES[action];
        if (!status) return;

        try {
          const msg = await interaction.channel.messages.fetch(messageId);
          const embed = EmbedBuilder.from(msg.embeds[0]);

          embed.setColor(status.color);
          embed.setTitle(`${status.emoji}  Suggestion ${status.label.toLowerCase()}`);
          embed.setFields(
            ...msg.embeds[0].fields.filter(f => f.name !== '📊 Statut' && !f.name.includes('Statut')),
            { name: `${EMOJIS.chart} Statut`, value: `\`${status.emoji} ${status.label}\` • par ${interaction.user}`, inline: true }
          );

          await msg.edit({ embeds: [embed], components: [] });
          updateSuggestionStatus(messageId, action === 'approve' ? 'approved' : 'rejected');

          await interaction.reply({
            embeds: [baseEmbed({
              color: status.color,
              title: `${status.emoji}  Suggestion ${status.label.toLowerCase()}`,
              description: `La suggestion a bien été marquée comme **${status.label.toLowerCase()}**.\n\n${DIVIDER}\n${EMOJIS.moon} Décision de ${interaction.user}.`
            })],
            ephemeral: true
          });
        } catch (err) {
          await interaction.reply({
            embeds: [baseEmbed({
              color: config.errorColor,
              description: `${EMOJIS.error} Impossible de retrouver cette suggestion.`
            })],
            ephemeral: true
          });
        }
      }
      return;
    }
  }
};
