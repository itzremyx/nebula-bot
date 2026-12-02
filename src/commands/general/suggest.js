const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { baseEmbed, EMOJIS, THEME, DIVIDER } = require('../../utils/embeds');
const { createSuggestion, getGuildFeature } = require('../../utils/database');
const config = require('../../config');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('suggest')
    .setDescription('Propose une suggestion pour le serveur.')
    .addStringOption(option =>
      option.setName('suggestion')
        .setDescription('Ta suggestion')
        .setMinLength(10)
        .setMaxLength(1000)
        .setRequired(true)),
  async execute(interaction) {
    const suggestion = interaction.options.getString('suggestion');
    const channelId = getGuildFeature(interaction.guildId, 'suggestion_channel_id');

    if (!channelId) {
      return interaction.reply({
        embeds: [baseEmbed({
          color: config.errorColor,
          description: `${EMOJIS.error} Aucun salon de suggestions configuré.\n${DIVIDER}\n${EMOJIS.info} Un administrateur doit le définir via \`/setup\` → *Salon de suggestions*.`
        })],
        ephemeral: true
      });
    }

    try {
      const channel = await interaction.client.channels.fetch(channelId);
      if (!channel || !channel.isTextBased()) {
        return interaction.reply({
          embeds: [baseEmbed({ color: config.errorColor, description: `${EMOJIS.error} Le salon de suggestions est introuvable.` })],
          ephemeral: true
        });
      }

      const embed = baseEmbed({
        color: THEME.accent,
        author: {
          name: 'Nebula • Suggestions',
          iconURL: interaction.user.displayAvatarURL({ dynamic: true })
        },
        title: `${EMOJIS.star}  Nouvelle suggestion`,
        description: [`> ${suggestion.replace(/\n/g, '\n> ')}`, '', DIVIDER].join('\n'),
        fields: [
          { name: `${EMOJIS.moon} Auteur`, value: `${interaction.user}`, inline: true },
          { name: `${EMOJIS.calendar} Date`, value: `<t:${Math.floor(Date.now() / 1000)}:f>`, inline: true },
          { name: `${EMOJIS.chart} Statut`, value: '`⏳ En attente`', inline: true }
        ],
        thumbnail: interaction.user.displayAvatarURL({ dynamic: true, size: 256 }),
        footerText: 'Suggestions stellaires'
      });

      const msg = await channel.send({ embeds: [embed] });

      // Les customId portent l'ID du message, connu seulement après l'envoi
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`suggest_approve_${msg.id}`)
          .setLabel('Accepter')
          .setEmoji('✅')
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId(`suggest_reject_${msg.id}`)
          .setLabel('Refuser')
          .setEmoji('❌')
          .setStyle(ButtonStyle.Danger)
      );
      await msg.edit({ components: [row] });

      createSuggestion(interaction.guildId, channelId, msg.id, interaction.user.id, suggestion);

      await interaction.reply({
        embeds: [baseEmbed({
          color: config.successColor,
          title: `${EMOJIS.success}  Suggestion envoyée`,
          description: [
            `Ta suggestion a été publiée dans <#${channelId}>.`,
            '',
            DIVIDER,
            `${EMOJIS.planet} Le staff l'examinera sous peu.`
          ].join('\n')
        })],
        ephemeral: true
      });
    } catch (err) {
      console.error('[suggest] Erreur :', err.message);
      await interaction.reply({
        embeds: [baseEmbed({ color: config.errorColor, description: `${EMOJIS.error} Impossible d'envoyer la suggestion.` })],
        ephemeral: true
      });
    }
  }
};
