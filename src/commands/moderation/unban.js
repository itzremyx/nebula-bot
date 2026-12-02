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

module.exports = {
  data: new SlashCommandBuilder()
    .setName('unban')
    .setDescription('Débannit un utilisateur par son ID.')
    .addStringOption(option =>
      option.setName('id')
        .setDescription('ID de l\'utilisateur à débannir')
        .setRequired(true))
    .addStringOption(option =>
      option.setName('raison').setDescription('Raison du déban')),
  async execute(interaction) {
    if (!interaction.memberPermissions.has('BanMembers')) return noPermission(interaction);

    const userId = interaction.options.getString('id');
    const reason = interaction.options.getString('raison') ?? 'Aucune raison fournie';

    if (!/^\d{17,}$/.test(userId)) {
      return interaction.reply({
        embeds: [baseEmbed({ color: config.errorColor, description: `${EMOJIS.error} Cet ID d\'utilisateur est invalide.` })],
        ephemeral: true
      });
    }

    const bans = await interaction.guild.bans.fetch();
    if (!bans.has(userId)) {
      return interaction.reply({
        embeds: [baseEmbed({ color: config.errorColor, description: `${EMOJIS.error} Cet utilisateur n\'est pas banni.` })],
        ephemeral: true
      });
    }

    await interaction.guild.bans.remove(userId, reason);
    const user = bans.get(userId).user;

    await interaction.reply({
      embeds: [baseEmbed({
        title: `${EMOJIS.success} Utilisateur débanni`,
        fields: [
          { name: '👤 Utilisateur', value: `${user.tag} (\`${user.id}\`)`, inline: true },
          { name: '🛡️ Modérateur', value: interaction.user.tag, inline: true },
          { name: '📝 Raison', value: reason }
        ]
      })]
    });

    mod(`UNBAN | ${interaction.user.tag} (${interaction.user.id}) a débanni ${user.tag} (${user.id}) — Raison: ${reason}`);
    await sendLog(interaction.client, {
      action: 'Débanissement',
      emoji: EMOJIS.success,
      guildId: interaction.guildId,
      moderator: interaction.user,
      target: user,
      reason
    });
    await recordModAction(interaction.guildId, interaction.user.id, 'UNBAN', user.id);
  }
};
