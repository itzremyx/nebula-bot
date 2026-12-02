const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed, EMOJIS, THEME, DIVIDER } = require('../../utils/embeds');
const { mod } = require('../../utils/logger');
const { sendLog } = require('../../utils/modlog');
const { closeTicket, getTicket, getGuildSetting } = require('../../utils/database');
const { buildTranscript } = require('../../utils/transcript');
const config = require('../../config');

function noPermission(interaction) {
  return interaction.reply({
    embeds: [baseEmbed({ color: config.errorColor, description: `${EMOJIS.error} Tu n\'as pas la permission de fermer ce ticket.` })],
    ephemeral: true
  });
}

/**
 * Construit l'embed de fermeture.
 */
function closeEmbed(ticket, interaction, messageCount) {
  const fields = [
    { name: `${EMOJIS.planet} Membre`, value: `<@${ticket.userId}>`, inline: true },
    { name: `${EMOJIS.star} Catégorie`, value: ticket.category, inline: true },
    { name: `${EMOJIS.shield} Fermé par`, value: `${interaction.user.tag}`, inline: true }
  ];

  if (messageCount != null) {
    fields.push({ name: `${EMOJIS.chart} Messages archivés`, value: `\`${messageCount}\``, inline: true });
  }

  return baseEmbed({
    color: config.errorColor,
    author: { name: 'Nebula • Support' },
    title: `${EMOJIS.lock}  Ticket fermé`,
    description: [
      `Ce ticket a été fermé par ${interaction.user}.`,
      '',
      DIVIDER,
      `${EMOJIS.moon} Ce salon sera supprimé dans **5 secondes**.`
    ].join('\n'),
    fields,
    footerText: 'Support stellaire'
  });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ticket-close')
    .setDescription('Ferme le ticket actuel et en archive l\'historique.'),

  async execute(interaction) {
    const channel = interaction.channel;
    const ticket = getTicket(channel.id);

    if (!ticket) {
      return interaction.reply({
        embeds: [baseEmbed({
          color: config.warningColor,
          description: `${EMOJIS.warn} Ce salon n'est pas un ticket.`
        })],
        ephemeral: true
      });
    }

    const isStaff = interaction.memberPermissions?.has('ManageChannels') ||
      interaction.member?.roles.cache.some(r => r.name.toLowerCase().includes('staff') ||
        r.name.toLowerCase().includes('mod'));

    if (!isStaff && ticket.userId !== interaction.user.id) {
      return noPermission(interaction);
    }

    if (ticket.status === 'closed') {
      return interaction.reply({
        embeds: [baseEmbed({
          color: config.warningColor,
          description: `${EMOJIS.warn} Ce ticket est déjà en cours de fermeture.`
        })],
        ephemeral: true
      });
    }

    await interaction.deferReply();

    // Marquer fermé tout de suite pour éviter un double appel
    closeTicket(channel.id);

    // Générer le transcript avant la suppression du salon
    let transcript = null;
    try {
      transcript = await buildTranscript(channel, {
        ...ticket,
        userEntry: interaction.client.users.cache.get(ticket.userId)?.tag ?? ticket.userId
      });
    } catch (err) {
      console.error('[ticket-close] Erreur génération du transcript :', err.message);
    }

    await interaction.editReply({
      embeds: [closeEmbed(ticket, interaction, transcript?.messageCount)]
    });

    mod(`TICKET CLOSE | ${interaction.user.tag} (${interaction.user.id}) a fermé le ticket de <@${ticket.userId}> (${ticket.category}) — ${transcript?.messageCount ?? 0} messages`);

    await sendLog(interaction.client, {
      action: 'Fermeture de ticket',
      emoji: EMOJIS.lock,
      guildId: interaction.guildId,
      moderator: interaction.user,
      target: await interaction.client.users.fetch(ticket.userId)
        .catch(() => ({ tag: ticket.userId, id: ticket.userId })),
      reason: `Catégorie: ${ticket.category} • ${transcript?.messageCount ?? 0} messages archivés`,
      channel: channel.id
    });

    // Envoyer le transcript au membre dans ses MP (si possible)
    if (transcript) {
      try {
        const user = await interaction.client.users.fetch(ticket.userId);
        await user.send({
          embeds: [baseEmbed({
            color: THEME.accent,
            title: `${EMOJIS.galaxy}  Ton ticket a été fermé`,
            description: [
              `Le ticket **${ticket.category}** a été fermé par ${interaction.user.tag}.`,
              '',
              DIVIDER,
              `${EMOJIS.info} L'historique complet est archivé ci-dessous.`
            ].join('\n'),
            footerText: 'Support stellaire'
          })],
          files: [transcript.filePath]
        });
      } catch {
        // MP fermés : on ignore
      }
    }

    // Publier le transcript dans le salon de logs de modération
    const logsChannelId = getGuildSetting(interaction.guildId, 'mod_logs_channel_id') || config.modLogsChannelId;
    if (transcript && logsChannelId) {
      try {
        const logsChannel = await interaction.client.channels.fetch(logsChannelId);
        if (logsChannel?.isTextBased()) {
          await logsChannel.send({
            content: `${EMOJIS.ticket} **Transcript** ${EMOJIS.dot} ticket de <@${ticket.userId}> fermé par ${interaction.user.tag}`,
            files: [transcript.filePath]
          });
        }
      } catch (err) {
        console.error('[ticket-close] Envoi du transcript dans les logs impossible :', err.message);
      }
    }

    setTimeout(async () => {
      try {
        await channel.delete('Ticket fermé');
      } catch (err) {
        console.error('[ticket-close] Erreur suppression salon :', err.message);
      }
    }, 5000);
  }
};
