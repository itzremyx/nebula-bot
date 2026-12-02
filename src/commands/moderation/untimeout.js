const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed, modLogEmbed, EMOJIS } = require('../../../utils/embeds');
const { mod } = require('../../../utils/logger');
const { sendLog } = require('../../../utils/modlog');
const { recordModAction } = require('../../../utils/database');
const config = require('../../../config');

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
    .setName('untimeout')
    .setDescription('Retire le timeout d\'un membre.')
    .addUserOption(option =>
      option.setName('membre').setDescription('Le membre à libérer').setRequired(true))
    .addStringOption(option =>
      option.setName('raison').setDescription('Raison de la suppression du timeout')),
  async execute(interaction) {
    if (!interaction.memberPermissions.has('ModerateMembers')) return noPermission(interaction);

    const target = interaction.options.getUser('membre');
    const member = interaction.guild.members.cache.get(target.id);
    if (!member) return memberNotFound(interaction);
    if (member.permissions.has('Administrator')) return cannotModerate(interaction);

    const reason = interaction.options.getString('raison') ?? 'Aucune raison fournie';

    await member.timeout(null, reason);

    await interaction.reply({
      embeds: [baseEmbed({
        title: `${EMOJIS.success} Timeout retiré`,
        fields: [
          { name: '👤 Membre', value: `${target.tag} (\`${target.id}\`)`, inline: true },
          { name: '🛡️ Modérateur', value: interaction.user.tag, inline: true },
          { name: '📝 Raison', value: reason }
        ]
      })]
    });

    mod(`UNTIMEOUT | ${interaction.user.tag} (${interaction.user.id}) a retiré le timeout de ${target.tag} (${target.id}) — Raison: ${reason}`);
    await sendLog(interaction.client, {
      action: 'Retrait de timeout',
      emoji: EMOJIS.success,
      guildId: interaction.guildId,
      moderator: interaction.user,
      target,
      reason
    });
    await recordModAction(interaction.guildId, interaction.user.id, 'UNTIMEOUT', target.id);
  }
};
