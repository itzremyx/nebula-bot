const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { baseEmbed } = require('../../utils/embeds');
const { mod } = require('../../utils/logger');
const { sendLog } = require('../../utils/modlog');
const { recordModAction } = require('../../utils/database');
const config = require('../../config');

function noPermission(interaction) {
  return interaction.reply({
    embeds: [baseEmbed({ color: config.errorColor, title: `❌ Tu n\'as pas la permission de supprimer des messages.` })],
    ephemeral: true
  });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('purge')
    .setDescription('Supprime plusieurs messages d\'un salon.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption(option =>
      option.setName('nombre')
        .setDescription('Nombre de messages à supprimer (1-100)')
        .setMinValue(1)
        .setMaxValue(config.maxPurgeCount)
        .setRequired(true))
    .addUserOption(option =>
      option.setName('membre')
        .setDescription('N\'effacer que les messages de ce membre')),
  async execute(interaction) {
    if (!interaction.memberPermissions?.has('ManageMessages')) return noPermission(interaction);

    const amount = interaction.options.getInteger('nombre');
    const target = interaction.options.getUser('membre');
    const channel = interaction.channel;

    if (!channel.isTextBased()) {
      return interaction.reply({
        embeds: [baseEmbed({ color: config.errorColor, title: `❌ Cette commande ne fonctionne que dans un salon textuel.` })],
        ephemeral: true
      });
    }

    const messages = await channel.messages.fetch({ limit: config.maxPurgeCount });
    let toDelete = messages.filter(m => !target || m.author?.id === target.id).first(amount);

    if (toDelete.length === 0) {
      return interaction.reply({
        embeds: [baseEmbed({ color: config.warningColor, title: `⚠️ Aucun message trouvé à supprimer.` })],
        ephemeral: true
      });
    }

    await channel.bulkDelete(toDelete, true);

    await interaction.reply({
      embeds: [baseEmbed({
        title: `Messages supprimés`,
        fields: [
          { name: 'Salon', value: `<#${channel.id}>`, inline: true },
          { name: 'Quantité', value: String(toDelete.length), inline: true },
          { name: 'Filtre', value: target ? `<@${target.id}>` : 'Tous', inline: true },
          { name: 'Modérateur', value: interaction.user.tag, inline: true }
        ]
      })]
    });

    mod(`PURGE | ${interaction.user.tag} (${interaction.user.id}) a supprimé ${toDelete.length} message(s) dans ${channel.name}${target ? ` (filtre: ${target.tag})` : ''}`);
    await sendLog(interaction.client, {
      action: 'Purge de messages',
      guildId: interaction.guildId,
      moderator: interaction.user,
      target: target || null,
      reason: `${toDelete.length} message(s) supprimé(s)`,
      channel: channel.id
    });
    await recordModAction(interaction.guildId, interaction.user.id, 'PURGE', target ? target.id : channel.id, `${toDelete.length} message(s) supprimé(s)`);
  }
};
