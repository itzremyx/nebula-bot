const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { baseEmbed } = require('../../utils/embeds');
const { getModAction, getModActionsFor } = require('../../utils/database');
const config = require('../../config');

// Libellé lisible de chaque type d'action enregistré par les commandes.
const ACTION_LABELS = {
  WARN: 'Avertissement',
  BAN: 'Bannissement',
  UNBAN: 'Débannissement',
  KICK: 'Expulsion',
  TIMEOUT: 'Timeout',
  UNTIMEOUT: 'Retrait de timeout',
  PURGE: 'Purge de messages',
  SLOWMODE: 'Mode lent',
  ADDROLE: 'Ajout de rôle',
  REMOVEROLE: 'Retrait de rôle',
  XP_GIVE: 'XP ajouté',
  XP_SET: 'XP fixé',
  XP_RESET: 'XP remis à zéro'
};

// Ces deux actions visent un salon : `<@id>` y afficherait une mention cassée.
const CHANNEL_ACTIONS = new Set(['PURGE', 'SLOWMODE']);

const HISTORY_LIMIT = 5;

function noPermission(interaction) {
  return interaction.reply({
    embeds: [baseEmbed({ color: config.errorColor, title: `❌ Tu n'as pas la permission d'utiliser cette commande.` })],
    ephemeral: true
  });
}

function errorEmbed(title, description) {
  return baseEmbed({ color: config.errorColor, title: `❌ ${title}`, description });
}

function actionLabel(actionType) {
  return ACTION_LABELS[actionType] ?? actionType;
}

function targetLabel(action) {
  return CHANNEL_ACTIONS.has(action.actionType) ? `<#${action.targetId}>` : `<@${action.targetId}>`;
}

function discordDate(iso) {
  const ms = new Date(iso).getTime();
  return Number.isNaN(ms) ? '—' : `<t:${Math.floor(ms / 1000)}:F>`;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('case')
    .setDescription('Affiche un dossier de modération, ou l\'historique d\'un membre.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addIntegerOption(option =>
      option.setName('dossier')
        .setDescription('Numéro du dossier à consulter')
        .setMinValue(1))
    .addUserOption(option =>
      option.setName('membre')
        .setDescription(`Membre dont voir les ${HISTORY_LIMIT} derniers dossiers`)),

  async execute(interaction) {
    if (!interaction.memberPermissions?.has('ModerateMembers')) return noPermission(interaction);

    const id = interaction.options.getInteger('dossier');
    const target = interaction.options.getUser('membre');

    if (!id && !target) {
      return interaction.reply({
        embeds: [errorEmbed('Option manquante', 'Indique un numéro de dossier ou un membre.')],
        ephemeral: true
      });
    }

    if (id) {
      const action = getModAction(interaction.guildId, id);

      if (!action) {
        return interaction.reply({
          embeds: [errorEmbed('Dossier introuvable', `Aucun dossier \`#${id}\` sur ce serveur.`)],
          ephemeral: true
        });
      }

      return interaction.reply({
        embeds: [baseEmbed({
          title: `Dossier #${action.id}`,
          fields: [
            { name: 'Action', value: actionLabel(action.actionType), inline: true },
            { name: 'Cible', value: targetLabel(action), inline: true },
            { name: 'Modérateur', value: `<@${action.moderatorId}>`, inline: true },
            { name: 'Date', value: discordDate(action.createdAt), inline: true },
            { name: 'Raison', value: action.reason ?? 'Non renseignée' }
          ]
        })]
      });
    }

    const history = getModActionsFor(interaction.guildId, target.id, HISTORY_LIMIT);
    const embed = baseEmbed({
      title: `Dossiers de ${target.username}`,
      description: history.length === 0
        ? 'Ce membre n\'a aucun dossier de modération.'
        : undefined
    });

    if (history.length) {
      embed.addFields(history.map(action => ({
        name: `\`#${action.id}\` · ${actionLabel(action.actionType)}`,
        value: [
          `Raison : ${action.reason ?? 'non renseignée'}`,
          `Modérateur : <@${action.moderatorId}>`,
          `Date : ${discordDate(action.createdAt)}`
        ].join('\n'),
        inline: false
      })));
    }

    return interaction.reply({ embeds: [embed] });
  }
};
