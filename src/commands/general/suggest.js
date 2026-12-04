const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { baseEmbed, THEME } = require('../../utils/embeds');
const { createSuggestion, getGuildFeature, takeCommandCooldown } = require('../../utils/database');
const { voteRow } = require('../../utils/suggestions');
const { getModuleValue } = require('../../utils/modules');
const config = require('../../config');

/**
 * « 45 secondes », « 2 minutes » : une durée lisible plutôt qu'un nombre de ms.
 */
function formatDelay(ms) {
  const seconds = Math.ceil(ms / 1000);
  if (seconds < 60) return `${seconds} secondes`;
  const minutes = Math.ceil(seconds / 60);
  return minutes === 1 ? 'une minute' : `${minutes} minutes`;
}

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
          title: `❌ Aucun salon de suggestions configuré.\nUn administrateur doit le définir via \`/setup\` → *Salon de suggestions*.`
        })],
        ephemeral: true
      });
    }

    // Le cooldown se règle par serveur (page Modules). Il porte sur le membre,
    // pas sur le salon : envoyer trois idées d'affilée n'aide personne.
    const cooldownMs = getModuleValue(interaction.guildId, 'suggest_cooldown_ms');
    const cooldown = takeCommandCooldown(interaction.user.id, interaction.guildId, 'suggest', cooldownMs);
    if (!cooldown.allowed) {
      return interaction.reply({
        embeds: [baseEmbed({
          color: config.warningColor,
          title: `⚠️ Une idée à la fois`,
          description: `Tu pourras proposer une nouvelle suggestion dans \`${formatDelay(cooldown.retryInMs)}\`.`
        })],
        ephemeral: true
      });
    }

    try {
      const channel = await interaction.client.channels.fetch(channelId);
      if (!channel || !channel.isTextBased()) {
        return interaction.reply({
          embeds: [baseEmbed({ color: config.errorColor, title: `❌ Le salon de suggestions est introuvable.` })],
          ephemeral: true
        });
      }

      const embed = baseEmbed({
        color: THEME.accent,
        author: {
          name: 'Suggestions',
          iconURL: interaction.user.displayAvatarURL({ dynamic: true })
        },
        title: `Nouvelle suggestion`,
        description: `> ${suggestion.replace(/\n/g, '\n> ')}`,
        fields: [
          { name: `Auteur`, value: `${interaction.user}`, inline: true },
          { name: `Date`, value: `<t:${Math.floor(Date.now() / 1000)}:f>`, inline: true },
          { name: `Statut`, value: '`En attente`', inline: true }
        ],
        thumbnail: interaction.user.displayAvatarURL({ dynamic: true, size: 256 }),
        footerText: 'Suggestions'
      });

      const msg = await channel.send({ embeds: [embed] });

      // Les customId portent l'ID du message, connu seulement après l'envoi.
      // Accepter / Refuser reste réservé au staff ; les votes sont ouverts à tous.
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
      await msg.edit({ components: [row, voteRow(msg.id)] });

      createSuggestion(interaction.guildId, channelId, msg.id, interaction.user.id, suggestion);

      await interaction.reply({
        embeds: [baseEmbed({
          color: config.successColor,
          title: `✅ Suggestion envoyée`,
          description: [
            `Ta suggestion a été publiée dans <#${channelId}>.`,
            '',
            `Le staff l'examinera sous peu.`
          ].join('\n')
        })],
        ephemeral: true
      });
    } catch (err) {
      console.error('[suggest] Erreur :', err.message);
      await interaction.reply({
        embeds: [baseEmbed({ color: config.errorColor, title: `❌ Impossible d'envoyer la suggestion.` })],
        ephemeral: true
      });
    }
  }
};

