const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { baseEmbed } = require('../../utils/embeds');
const { mod } = require('../../utils/logger');
const { sendLog } = require('../../utils/modlog');
const { recordModAction } = require('../../utils/database');
const config = require('../../config');

function noPermission(interaction) {
  return interaction.reply({
    embeds: [baseEmbed({ color: config.errorColor, title: `❌ Tu n\'as pas la permission de gérer les salons.` })],
    ephemeral: true
  });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('slowmode')
    .setDescription('Définit le mode lent sur le salon actuel.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addIntegerOption(option =>
      option.setName('secondes')
        .setDescription('Délai en secondes (0 pour désactiver, max 21600)')
        .setMinValue(0)
        .setMaxValue(21600)
        .setRequired(true)),
  async execute(interaction) {
    if (!interaction.memberPermissions?.has('ManageChannels')) return noPermission(interaction);

    const seconds = interaction.options.getInteger('secondes');
    const channel = interaction.channel;

    if (!channel.isTextBased()) {
      return interaction.reply({
        embeds: [baseEmbed({ color: config.errorColor, title: `❌ Cette commande fonctionne uniquement dans un salon textuel.` })],
        ephemeral: true
      });
    }

    await channel.setRateLimitPerUser(seconds, `Slowmode par ${interaction.user.tag}`);

    await interaction.reply({
      embeds: [baseEmbed({
        title: seconds === 0 ? `✅ Mode lent désactivé` : `Mode lent activé`,
        fields: [
          { name: 'Salon', value: `<#${channel.id}>`, inline: true },
          { name: 'Délai', value: seconds === 0 ? 'Désactivé' : `${seconds} seconde(s)`, inline: true },
          { name: 'Modérateur', value: interaction.user.tag, inline: true }
        ]
      })]
    });

    mod(`SLOWMODE | ${interaction.user.tag} (${interaction.user.id}) a défini le slowmode à ${seconds}s dans ${channel.name}`);
    await sendLog(interaction.client, {
      action: 'Slowmode',
      guildId: interaction.guildId,
      moderator: interaction.user,
      target: null,
      reason: `${seconds === 0 ? 'Désactivé' : seconds + ' seconde(s)'}`,
      channel: channel.id
    });
    await recordModAction(interaction.guildId, interaction.user.id, 'SLOWMODE', channel.id, seconds === 0 ? 'Désactivé' : `${seconds} seconde(s)`);
  }
};
