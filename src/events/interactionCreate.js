const {
  EmbedBuilder,
  ActionRowBuilder,
  ChannelSelectMenuBuilder,
  ChannelType,
  RoleSelectMenuBuilder
} = require('discord.js');
const { baseEmbed, THEME } = require('../utils/embeds');
const {
  setGuildSetting,
  getGuildSetting,
  setWelcomeChannel,
  getWelcomeChannel,
  setGuildFeature,
  getGuildFeature,
  toggleAutoRole,
  getAutoRoles,
  updateSuggestionStatus,
  setSuggestionVote,
  getSuggestionVotes
} = require('../utils/database');
const { createPanel, createTicketChannel } = require('../utils/ticket');
const { publishRolesPanel, resolveAutoRoles, handleRolesInteraction } = require('../utils/roles');
const { voteRow, announceThreshold } = require('../utils/suggestions');
const { handleHelpInteraction, CUSTOM_ID: HELP_CUSTOM_ID } = require('../utils/help');
const config = require('../config');
const logger = require('../utils/logger');

function noPermission(interaction) {
  return interaction.reply({
    embeds: [baseEmbed({ color: config.errorColor, title: `❌ Tu dois être administrateur pour configurer le bot.` })],
    ephemeral: true
  });
}

const ON = `✅ Activé`;
const OFF = `❌ Désactivé`;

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
    author: { name: 'Dashboard', iconURL: guild.client.user.displayAvatarURL({ dynamic: true }) },
    title: `Configuration du serveur`,
    description: [
      `État des modules de Nebula sur **${guild.name}**.`,
      '',
    ].join('\n'),
    fields: [
      {
        name: `Logs de modération`,
        value: statusLine(modLogs ? `<#${modLogs}>` : null),
        inline: true
      },
      {
        name: `Bienvenue`,
        value: statusLine(welcomeChannel ? `<#${welcomeChannel}>` : null),
        inline: true
      },
      {
        name: `Suggestions`,
        value: statusLine(suggestChannel ? `<#${suggestChannel}>` : null),
        inline: true
      },
      {
        name: `Progression XP`,
        value: xpEnabled === 'true' ? ON : OFF,
        inline: true
      },
      {
        name: `Auto-rôles`,
        value: autoRoles.length ? autoRoles.map(r => `<@&${r}>`).join('\n') : '*Aucun rôle configuré*',
        inline: true
      },
      {
        name: `Modules actifs`,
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
function selectorEmbed(title, description) {
  return baseEmbed({
    color: THEME.accent,
    title,
    description: description
  });
}

/**
 * Signale une erreur de handler sans jamais lever à son tour.
 *
 * `src/index.js` branche cet événement sans filet et `src/utils/process.js`
 * traite une exception non gérée comme fatale : une erreur remontée d'ici
 * arrêterait tout le bot. La réponse elle-même peut échouer (interaction
 * expirée, salon supprimé), d'où le second `try`.
 */
async function reportError(interaction, error) {
  const label = interaction.customId || interaction.commandName || interaction.type;
  logger.error(`Interaction ${label} : ${error?.stack || error?.message || error}`);

  const content = 'Une erreur est survenue lors du traitement de cette action.';

  try {
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp({ content, ephemeral: true });
    } else {
      await interaction.reply({ content, ephemeral: true });
    }
  } catch (replyError) {
    logger.warn(`Interaction ${label} : réponse d'erreur impossible (${replyError.message})`);
  }
}

module.exports = {
  name: 'interactionCreate',
  async execute(interaction) {
    // Filet unique : aucun handler (menu, bouton, commande) ne doit pouvoir
    // remonter jusqu'au processus, où l'erreur serait fatale.
    try {
      await dispatch(interaction);
    } catch (error) {
      await reportError(interaction, error);
    }
  }
};

async function dispatch(interaction) {
  // --- Commandes slash ---
  if (interaction.isChatInputCommand()) {
    const command = interaction.client.commands.get(interaction.commandName);
    if (!command) return;

    try {
      await command.execute(interaction, interaction.client);
    } catch (error) {
      logger.error(`Erreur lors de l'exécution de la commande ${interaction.commandName} : ${error?.stack || error}`);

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
          .setPlaceholder('Choisir le salon des logs de modération...')
          .addChannelTypes(ChannelType.GuildText);

        await interaction.reply({
          embeds: [selectorEmbed('Logs de modération',
            'Sélectionne le salon textuel où Nebula consignera chaque action de modération.')],
          components: [new ActionRowBuilder().addComponents(channelSelect)],
          ephemeral: true
        });
      } else if (value === 'welcome') {
        const channelSelect = new ChannelSelectMenuBuilder()
          .setCustomId('setup_welcome_channel')
          .setPlaceholder('Choisir le salon de bienvenue...')
          .addChannelTypes(ChannelType.GuildText);

        await interaction.reply({
          embeds: [selectorEmbed('Bienvenue',
            'Sélectionne le salon où les nouveaux membres seront accueillis.')],
          components: [new ActionRowBuilder().addComponents(channelSelect)],
          ephemeral: true
        });
      } else if (value === 'ticket') {
        await createPanel(interaction.channel);

        await interaction.reply({
          embeds: [baseEmbed({
            color: config.successColor,
            title: `✅ Panel de tickets déployé`,
            description: `Le centre de support a été publié dans <#${interaction.channelId}>.\n\nLes membres peuvent désormais ouvrir un ticket en un clic.`
          })],
          ephemeral: true
        });
      } else if (value === 'suggest') {
        const channelSelect = new ChannelSelectMenuBuilder()
          .setCustomId('setup_suggest_channel')
          .setPlaceholder('Choisir le salon des suggestions...')
          .addChannelTypes(ChannelType.GuildText);

        await interaction.reply({
          embeds: [selectorEmbed('Suggestions',
            'Sélectionne le salon où la commande /suggest publiera les idées de la communauté.')],
          components: [new ActionRowBuilder().addComponents(channelSelect)],
          ephemeral: true
        });
      } else if (value === 'autoroles') {
        const roleSelect = new RoleSelectMenuBuilder()
          .setCustomId('setup_autoroles')
          .setPlaceholder('Choisir un rôle auto-attribuable...')
          .setMinValues(1)
          .setMaxValues(1);

        await interaction.reply({
          embeds: [selectorEmbed('Auto-rôles',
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
              title: `⚠️ Aucun auto-rôle configuré`,
              description: [
                'Ajoute d\'abord au moins un rôle via **Auto-rôles**, puis republie le panel.',
                '',
                `Les membres ne peuvent choisir que des rôles marqués auto-attribuables.`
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
            title: `✅ Panel de rôles publié`,
            description: [
              `Le menu de rôles est disponible dans <#${interaction.channelId}>.`,
              '',
              `**${roles.length}** rôle(s) proposés`,
              `· Message \`${messageId}\``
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
            title: `${enabled ? '✅' : '❌'} Progression XP ${enabled ? 'activée' : 'désactivée'}`,
            description: [
              enabled
                ? 'Les membres gagnent désormais de l\'XP en discutant.'
                : 'Les membres ne gagnent plus d\'XP en discutant.',
              '',
              `Consulte ta progression avec \`/rank\`.`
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
            color: THEME.accent,
            title: `Dashboard fermé`,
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
        ? `\n\n⚠️ **Attention :** ce rôle est au-dessus du mien dans la hiérarchie, je ne pourrai pas l'attribuer.`
        : '';

      await interaction.reply({
        embeds: [baseEmbed({
          color: added ? config.successColor : config.warningColor,
          title: added ? `✅ Auto-rôle ajouté` : `✅ Auto-rôle retiré`,
          description: [
            added
              ? `<@&${roleId}> est désormais **auto-attribuable**.`
              : `<@&${roleId}> a été **retiré** des auto-rôles.`,
            '',
            added
              ? `Publie le menu avec \`/setup\` → **Panel de rôles**.`
              : `Il n'apparaîtra plus dans le panel.`,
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
        body: `Chaque sanction sera désormais consignée dans <#${channelId}>.`
      },
      setup_welcome_channel: {
        title: 'Bienvenue',
        body: `Les nouveaux membres seront accueillis dans <#${channelId}>.`
      },
      setup_suggest_channel: {
        title: 'Suggestions',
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
        title: `✅ ${conf.title} configuré`,
        description: [
          conf.body,
          '',
          `${channelId ? `Salon · <#${channelId}>` : ''}`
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

    // Vote d'un membre : traité avant la branche staff, qui capte tout
    // `suggest_` et exigerait ManageMessages.
    if (interaction.customId.startsWith('suggest_vote_')) {
      const match = interaction.customId.match(/^suggest_vote_(up|down)_(\d+)$/);
      if (!match) return;

      const [, vote, messageId] = match;
      const votes = setSuggestionVote(messageId, interaction.user.id, vote);
      try {
        const msg = await interaction.channel.messages.fetch(messageId);
        const staffRow = msg.components[0];
        await msg.edit({
          components: staffRow ? [staffRow, voteRow(messageId, votes)] : [voteRow(messageId, votes)]
        });
      } catch (err) {
        logger.warn(`[suggest] Vote non rafraîchi : ${err.message}`);
      }

      // Une suggestion qui atteint son seuil prévient le staff, une seule fois.
      try {
        await announceThreshold(interaction.channel, messageId, votes);
      } catch (err) {
        logger.warn(`[suggest] Seuil non signalé : ${err.message}`);
      }

      const { mine } = votes;
      return interaction.reply({
        embeds: [baseEmbed({
          color: mine ? config.successColor : config.accentColor,
          title: mine ? `✅ Vote enregistré` : 'Vote retiré',
          description: [
            mine
              ? `Ton vote **${mine === 'up' ? 'pour' : 'contre'}** est comptabilisé.`
              : `Ton vote a été retiré. Clique à nouveau pour revoter.`,
            '',
            `Pour \`${votes.up}\` · Contre \`${votes.down}\``
          ].join('\n')
        })],
        ephemeral: true
      });
    }

    if (interaction.customId.startsWith('suggest_')) {
      if (!interaction.memberPermissions?.has('ManageMessages')) {
        return interaction.reply({
          embeds: [baseEmbed({
            color: config.errorColor,
            title: `❌ Tu dois pouvoir gérer les messages pour modérer une suggestion.`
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
        embed.setTitle(`${status.emoji} Suggestion ${status.label.toLowerCase()}`);
        embed.setFields(
          ...msg.embeds[0].fields.filter(f => f.name.trim() !== 'Statut' && !f.name.includes('Statut')),
          { name: `Statut`, value: `\`${status.label}\` · par ${interaction.user}`, inline: true }
        );

        // La décision fige la suggestion : les boutons staff disparaissent,
        // les votes restent lisibles mais ne bougent plus.
        const finalVotes = getSuggestionVotes(messageId);
        await msg.edit({ embeds: [embed], components: [voteRow(messageId, finalVotes, { disabled: true })] });
        updateSuggestionStatus(messageId, action === 'approve' ? 'approved' : 'rejected');

        await interaction.reply({
          embeds: [baseEmbed({
            color: status.color,
            title: `${status.emoji}  Suggestion ${status.label.toLowerCase()}`,
            description: `La suggestion a bien été marquée comme **${status.label.toLowerCase()}**.\n\nDécision de ${interaction.user}.`
          })],
          ephemeral: true
        });
      } catch (err) {
        await interaction.reply({
          embeds: [baseEmbed({
            color: config.errorColor,
            title: `❌ Impossible de retrouver cette suggestion.`
          })],
          ephemeral: true
        });
      }
    }
    return;
  }
}
