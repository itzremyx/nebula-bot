const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed, modLogEmbed, EMOJIS } = require('../../../utils/embeds');
const { mod } = require('../../../utils/logger');
const { sendLog } = require('../../../utils/modlog');
const { recordModAction } = require('../../../utils/database');
const config = require('../../../config');

const DUREES = [
  ['10 minutes', 600000],
  ['30 minutes', 1800000],
  ['1 heure', 3600000],
  ['6 heures', 21600000],
  ['12 heures', 43200000],
  ['1 jour', 86400000],
  ['3 jours', 259200000],
  ['7 jours', 604800000],
  ['14 jours', 1209600000],
  ['28 jours', 2419200000]
];

function noPermission(interaction) {
  return interaction.reply({
    embeds: [baseEmbed({ color: config.errorColor, description: `${EMOJIS.error} Tu n\'as pas la permission d\'utiliser cette commande.` })],
    ephemeral: true
  });
}

function cannotModerate(interaction) {
  return interaction.reply({
    embeds: [baseEmbed({ color: config.errorColor, description: `${EMOJIS.error} Je ne peux pas modérer un administrateur.` })],
    ephemeral: true
  });
}

function memberNotFound(interaction) {
  return interaction.reply({
    embeds: [baseEmbed({ color: config.errorColor, description: `${EMOJIS.error} Ce membre n\'est pas sur le serveur.` })],
    ephemeral: true
  });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('Met un membre en timeout (mise en sourdine temporaire).')
    .addUserOption(option =>
      option.setName('membre').setDescription('Le membre à mettre en timeout').setRequired(true))
    .addStringOption(option =>
      option.setName('duree')
        .setDescription('Durée du timeout')
        .setRequired(true)
        .addChoices(DUREES.map(([name, ms]) => ({ name, value: String(ms) }))))
    .addStringOption(option =>
      option.setName('raison').setDescription('Raison du timeout')),
  async execute(interaction) {
    if (!interaction.memberPermissions.has('ModerateMembers')) return noPermission(interaction);

    const target = interaction.options.getUser('membre');
    const member = interaction.guild.members.cache.get(target.id);
    if (!member) return memberNotFound(interaction);
    if (member.permissions.has('Administrator')) return cannotModerate(interaction);

    const durationMs = parseInt(interaction.options.getString('duree'), 10);
    const durationName = DUREES.find(([, ms]) => ms === durationMs)?.[0] || `${durationMs} ms`;
    const reason = interaction.options.getString('raison') ?? 'Aucune raison fournie';

    await member.timeout(durationMs, reason);

    await interaction.reply({
      embeds: [baseEmbed({
        title: `${EMOJIS.star} Timeout appliqué`,
        fields: [
          { name: '👤 Membre', value: `${target.tag} (\`${target.id}\`)`, inline: true },
          { name: '🛡️ Modérateur', value: interaction.user.tag, inline: true },
          { name: '⏳ Durée', value: durationName, inline: true },
          { name: '📝 Raison', value: reason }
        ]
      })]
    });

    mod(`TIMEOUT | ${interaction.user.tag} (${interaction.user.id}) a mis ${target.tag} (${target.id}) en timeout pendant ${durationName} — Raison: ${reason}`);
    await sendLog(interaction.client, {
      action: 'Timeout',
      emoji: '⏳',
      guildId: interaction.guildId,
      moderator: interaction.user,
      target,
      reason,
      duration: durationName
    });
    await recordModAction(interaction.guildId, interaction.user.id, 'TIMEOUT', target.id);
  }
};
