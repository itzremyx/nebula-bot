const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { baseEmbed, EMOJIS } = require('../../../utils/embeds');
const { createSuggestion } = require('../../../utils/database');
const config = require('../../../config');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('suggest')
    .setDescription('Propose une suggestion pour le serveur.')
    .addStringOption(option =>
      option.setName('suggestion')
        .setDescription('Ta suggestion')
        .setRequired(true)),
  async execute(interaction) {
    const suggestion = interaction.options.getString('suggestion');
    const channelId = require('../../../utils/database').getGuildFeature(interaction.guildId, 'suggestion_channel_id');

    if (!channelId) {
      return interaction.reply({
        embeds: [baseEmbed({
          color: config.errorColor,
          description: `${EMOJIS.error} Aucun salon de suggestions configuré. Un administrateur doit définir un salon via /setup.`
        })],
        ephemeral: true
      });
    }

    try {
      const channel = await interaction.client.channels.fetch(channelId);
      if (!channel || !channel.isTextBased()) {
        return interaction.reply({
          embeds: [baseEmbed({ color: config.errorColor, description: `${EMOJIS.error} Le salon de suggestions configuré est introuvable.` })],
          ephemeral: true
        });
      }

      const embed = new EmbedBuilder()
        .setColor(0x7c3aed)
        .setTitle(`${EMOJIS.star} Nouvelle suggestion`)
        .setDescription(suggestion)
        .addFields(
          { name: '👤 Auteur', value: `<@${interaction.user.id}>`, inline: true },
          { name: '📅 Date', value: `<t:${Math.floor(Date.now() / 1000)}:F>`, inline: true }
        )
        .setTimestamp()
        .setFooter({ text: 'Nebula • Suggestions stellaire', iconURL: interaction.user.displayAvatarURL() });

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`suggest_approve_${interaction.id}`)
          .setLabel('✅ Accepter')
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId(`suggest_reject_${interaction.id}`)
          .setLabel('❌ Refuser')
          .setStyle(ButtonStyle.Danger),
        new ButtonBuilder()
          .setCustomId(`suggest_pending_${interaction.id}`)
          .setLabel('⏳ En attente')
          .setStyle(ButtonStyle.Secondary)
      );

      const msg = await channel.send({ embeds: [embed], components: [row] });

      createSuggestion(interaction.guildId, channelId, msg.id, interaction.user.id, suggestion);

      await interaction.reply({
        embeds: [baseEmbed({
          title: `${EMOJIS.success} Suggestion envoyée`,
          description: `Ta suggestion a été postée dans <#${channelId}>.`
        })],
        ephemeral: true
      });
    } catch (err) {
      console.error('[suggest] Erreur :', err.message);
      await interaction.reply({
        embeds: [baseEmbed({ color: config.errorColor, description: `${EMOJIS.error} Impossible d\'envoyer la suggestion.` })],
        ephemeral: true
      });
    }
  }
};
