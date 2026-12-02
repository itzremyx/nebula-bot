const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { baseEmbed, EMOJIS } = require('../../../utils/embeds');
const { mod } = require('../../../utils/logger');
const { sendLog } = require('../../../utils/modlog');
const { closeTicket } = require('../../../utils/database');
const config = require('../../../config');

function noPermission(interaction) {
  return interaction.reply({
    embeds: [baseEmbed({ color: config.errorColor, description: `${EMOJIS.error} Tu n\'as pas la permission de fermer ce ticket.` })],
    ephemeral: true
  });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ticket-close')
    .setDescription('Ferme le ticket actuel.'),
  async execute(interaction) {
    const channel = interaction.channel;
    const ticket = require('../../../utils/database').getTicket(channel.id);

    if (!ticket) {
      return interaction.reply({
        embeds: [baseEmbed({ color: config.warningColor, description: `${EMOJIS.warn} Ce salon n\'est pas un ticket.` })],
        ephemeral: true
      });
    }

    const isStaff = interaction.member.permissions.has('ManageChannels') ||
      interaction.member.roles.cache.some(r => r.name.toLowerCase().includes('staff') ||
                                               r.name.toLowerCase().includes('mod'));

    if (!isStaff && ticket.userId !== interaction.user.id) {
      return noPermission(interaction);
    }

    // Embed de fermeture
    const closeEmbed = new EmbedBuilder()
      .setColor(config.errorColor)
      .setTitle(`${EMOJIS.error} Ticket fermé`)
      .setDescription(`Ce ticket a été fermé par ${interaction.user}.`)
      .addFields([
        { name: '👤 Utilisateur', value: `<@${ticket.userId}>`, inline: true },
        { name: '📂 Catégorie', value: ticket.category, inline: true },
        { name: '🛡️ Fermé par', value: interaction.user.tag, inline: true }
      ])
      .setTimestamp();

    await interaction.reply({ embeds: [closeEmbed] });

    mod(`TICKET CLOSE | ${interaction.user.tag} (${interaction.user.id}) a fermé le ticket de <@${ticket.userId}> (${ticket.category})`);
    await sendLog(interaction.client, {
      action: 'Fermeture de ticket',
      emoji: EMOJIS.error,
      guildId: interaction.guildId,
      moderator: interaction.user,
      target: await interaction.client.users.fetch(ticket.userId).catch(() => ({ tag: ticket.userId, id: ticket.userId })),
      reason: `Catégorie: ${ticket.category}`
    });

    // Supprimer le ticket de la base et supprimer le salon après un délai
    closeTicket(channel.id);

    setTimeout(async () => {
      try {
        await channel.delete('Ticket fermé');
      } catch (err) {
        console.error('[ticket-close] Erreur suppression salon :', err.message);
      }
    }, 5000);
  }
};
