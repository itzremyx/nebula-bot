const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed, modLogEmbed, EMOJIS } = require('../../../utils/embeds');
const { mod } = require('../../../utils/logger');
const { sendLog } = require('../../../utils/modlog');
const { addWarn, recordModAction } = require('../../../utils/database');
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
    .setName('warn')
    .setDescription('Avertit un membre du serveur.')
    .addUserOption(option =>
      option.setName('membre').setDescription('Le membre à avertir').setRequired(true))
    .addStringOption(option =>
      option.setName('raison').setDescription('Raison de l\'avertissement').setRequired(true)),
  async execute(interaction) {
    if (!interaction.memberPermissions.has('ModerateMembers')) return noPermission(interaction);

    const target = interaction.options.getUser('membre');
    const reason = interaction.options.getString('raison');
    const member = interaction.guild.members.cache.get(target.id);

    if (member && member.permissions.has('Administrator')) return cannotModerate(interaction);

    const warnId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    addWarn(interaction.guildId, target.id, {
      id: warnId,
      moderatorId: interaction.user.id,
      reason,
      timestamp: new Date().toISOString(),
      channelId: interaction.channelId
    });

    // Notification par message privé (si possible)
    try {
      await target.send({
        embeds: [baseEmbed({
          title: `${EMOJIS.star} Avertissement - ${interaction.guild.name}`,
          description: 'Tu as reçu un avertissement sur ce serveur communautaire Minecraft.',
          fields: [{ name: '📝 Raison', value: reason }]
        })]
      });
    } catch (err) {
      // MP fermé ou bot bloqué : on ignore
    }

    const warns = require('../../../utils/database').getWarns(interaction.guildId, target.id);

    await interaction.reply({
      embeds: [baseEmbed({
        title: `${EMOJIS.warn} Membre averti`,
        fields: [
          { name: '👤 Membre', value: `${target.tag} (\`${target.id}\`)`, inline: true },
          { name: '🛡️ Modérateur', value: interaction.user.tag, inline: true },
          { name: '📝 Raison', value: reason },
          { name: '📋 Total d\'avertissements', value: String(warns.length), inline: true }
        ]
      })]
    });

    mod(`WARN | ${interaction.user.tag} (${interaction.user.id}) a averti ${target.tag} (${target.id}) — Raison: ${reason}`);
    await sendLog(interaction.client, {
      action: 'Avertissement',
      emoji: EMOJIS.warn,
      guildId: interaction.guildId,
      moderator: interaction.user,
      target,
      reason,
      channel: interaction.channelId
    });
    await recordModAction(interaction.guildId, interaction.user.id, 'WARN', target.id);
  }
};
