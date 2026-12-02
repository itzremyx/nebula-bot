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

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Bannit un membre du serveur.')
    .addUserOption(option =>
      option.setName('membre').setDescription('L\'utilisateur à bannir').setRequired(true))
    .addStringOption(option =>
      option.setName('raison').setDescription('Raison du bannissement'))
    .addNumberOption(option =>
      option.setName('jours')
        .setDescription("Jours d'historique de messages à supprimer (0-7)")
        .setMinValue(0)
        .setMaxValue(7)),
  async execute(interaction) {
    if (!interaction.memberPermissions.has('BanMembers')) return noPermission(interaction);

    const target = interaction.options.getUser('membre');
    const reason = interaction.options.getString('raison') ?? 'Aucune raison fournie';
    const days = interaction.options.getInteger('jours') ?? 0;

    try {
      await interaction.guild.members.ban(target, { days, reason });
    } catch (err) {
      return interaction.reply({
        embeds: [baseEmbed({ color: config.errorColor, description: `${EMOJIS.error} Impossible de bannir cet utilisateur : ${err.message}` })],
        ephemeral: true
      });
    }

    await interaction.reply({
      embeds: [baseEmbed({
        title: `${EMOJIS.planet} Membre banni`,
        fields: [
          { name: '👤 Membre', value: `${target.tag} (\`${target.id}\`)`, inline: true },
          { name: '🛡️ Modérateur', value: interaction.user.tag, inline: true },
          { name: '🗓️ Historique supprimé', value: `${days} jour(s)`, inline: true },
          { name: '📝 Raison', value: reason }
        ]
      })]
    });

    mod(`BAN | ${interaction.user.tag} (${interaction.user.id}) a banni ${target.tag} (${target.id}) — Raison: ${reason}`);
    await sendLog(interaction.client, {
      action: 'Bannissement',
      emoji: EMOJIS.planet,
      guildId: interaction.guildId,
      moderator: interaction.user,
      target,
      reason
    });
    await recordModAction(interaction.guildId, interaction.user.id, 'BAN', target.id);
  }
};
