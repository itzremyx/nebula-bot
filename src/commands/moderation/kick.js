const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { baseEmbed } = require('../../utils/embeds');
const { mod } = require('../../utils/logger');
const { sendLog } = require('../../utils/modlog');
const { recordModAction } = require('../../utils/database');
const config = require('../../config');

function noPermission(interaction) {
  return interaction.reply({
    embeds: [baseEmbed({ color: config.errorColor, title: `❌ Tu n\'as pas la permission d\'utiliser cette commande.` })],
    ephemeral: true
  });
}

function cannotModerate(interaction) {
  return interaction.reply({
    embeds: [baseEmbed({ color: config.errorColor, title: `❌ Je ne peux pas modérer un administrateur.` })],
    ephemeral: true
  });
}

function memberNotFound(interaction) {
  return interaction.reply({
    embeds: [baseEmbed({ color: config.errorColor, title: `❌ Ce membre n\'est pas sur le serveur.` })],
    ephemeral: true
  });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Expulse un membre du serveur.')
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .addUserOption(option =>
      option.setName('membre').setDescription('Le membre à expulser').setRequired(true))
    .addStringOption(option =>
      option.setName('raison').setDescription('Raison de l\'expulsion')),
  async execute(interaction) {
    if (!interaction.memberPermissions?.has('KickMembers')) return noPermission(interaction);

    const target = interaction.options.getUser('membre');
    const member = interaction.guild.members.cache.get(target.id);
    if (!member) return memberNotFound(interaction);
    if (member.permissions.has('Administrator')) return cannotModerate(interaction);

    const reason = interaction.options.getString('raison') ?? 'Aucune raison fournie';

    try {
      await member.kick(reason);
    } catch (err) {
      return interaction.reply({
        embeds: [baseEmbed({ color: config.errorColor, title: `❌ Impossible d\'expulser ce membre : ${err.message}` })],
        ephemeral: true
      });
    }

    await interaction.reply({
      embeds: [baseEmbed({
        title: `Membre expulsé`,
        fields: [
          { name: 'Membre', value: `${target.tag} (\`${target.id}\`)`, inline: true },
          { name: 'Modérateur', value: interaction.user.tag, inline: true },
          { name: 'Raison', value: reason }
        ]
      })]
    });

    mod(`KICK | ${interaction.user.tag} (${interaction.user.id}) a expulsé ${target.tag} (${target.id}) — Raison: ${reason}`);
    await sendLog(interaction.client, {
      action: 'Expulsion',
      guildId: interaction.guildId,
      moderator: interaction.user,
      target,
      reason
    });
    await recordModAction(interaction.guildId, interaction.user.id, 'KICK', target.id, reason);
  }
};
