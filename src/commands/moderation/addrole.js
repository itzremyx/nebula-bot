const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed, EMOJIS } = require('../../../utils/embeds');
const { mod } = require('../../../utils/logger');
const { sendLog } = require('../../../utils/modlog');
const { recordModAction } = require('../../../utils/database');
const config = require('../../../config');

function noPermission(interaction) {
  return interaction.reply({
    embeds: [baseEmbed({ color: config.errorColor, description: `${EMOJIS.error} Tu n\'as pas la permission de gérer les rôles.` })],
    ephemeral: true
  });
}

function cannotManage(interaction) {
  return interaction.reply({
    embeds: [baseEmbed({ color: config.errorColor, description: `${EMOJIS.error} Je ne peux pas gérer ce rôle (hiérarchie Discord).` })],
    ephemeral: true
  });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('addrole')
    .setDescription('Ajoute un rôle à un membre.')
    .addUserOption(option =>
      option.setName('membre').setDescription('Le membre').setRequired(true))
    .addRoleOption(option =>
      option.setName('role').setDescription('Le rôle à ajouter').setRequired(true)),
  async execute(interaction) {
    if (!interaction.memberPermissions.has('ManageRoles')) return noPermission(interaction);

    const target = interaction.options.getUser('membre');
    const role = interaction.options.getRole('role');
    const member = interaction.guild.members.cache.get(target.id);

    if (!member) {
      return interaction.reply({
        embeds: [baseEmbed({ color: config.errorColor, description: `${EMOJIS.error} Ce membre n\'est pas sur le serveur.` })],
        ephemeral: true
      });
    }

    if (member.roles.cache.has(role.id)) {
      return interaction.reply({
        embeds: [baseEmbed({ color: config.warningColor, description: `${EMOJIS.warn} Ce membre possède déjà ce rôle.` })],
        ephemeral: true
      });
    }

    try {
      await member.roles.add(role, `Ajout par ${interaction.user.tag}`);
    } catch (err) {
      return cannotManage(interaction);
    }

    await interaction.reply({
      embeds: [baseEmbed({
        title: `${EMOJIS.success} Rôle ajouté`,
        fields: [
          { name: '👤 Membre', value: `${target.tag} (\`${target.id}\`)`, inline: true },
          { name: '🏷️ Rôle', value: `<@&${role.id}>`, inline: true },
          { name: '🛡️ Modérateur', value: interaction.user.tag, inline: true }
        ]
      })]
    });

    mod(`ADDROLE | ${interaction.user.tag} (${interaction.user.id}) a ajouté le rôle ${role.name} à ${target.tag} (${target.id})`);
    await sendLog(interaction.client, {
      action: 'Ajout de rôle',
      emoji: EMOJIS.success,
      guildId: interaction.guildId,
      moderator: interaction.user,
      target,
      reason: `Rôle: ${role.name}`
    });
    await recordModAction(interaction.guildId, interaction.user.id, 'ADDROLE', target.id);
  }
};
