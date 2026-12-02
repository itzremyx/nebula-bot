const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed, EMOJIS, DIVIDER } = require('../../utils/embeds');
const { getPendingLinks, getLinkByMCName } = require('../../utils/database');
const config = require('../../config');

/**
 * Formate une demande en attente sur une ligne lisible.
 */
function formatRequest(entry, index, guildId) {
  const owner = getLinkByMCName(guildId, entry.mcName);
  const conflict = owner && owner.userId !== entry.userId;
  const since = Math.floor(new Date(entry.linkedAt).getTime() / 1000);

  return [
    `**${index + 1}.** <@${entry.userId}> ${EMOJIS.dot} \`${entry.mcName}\``,
    `> Demandé <t:${since}:R>${conflict ? ` ${EMOJIS.warn} pseudo déjà validé pour <@${owner.userId}>` : ''}`
  ].join('\n');
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('link-review')
    .setDescription('[Staff] Liste les demandes de liaison Minecraft à valider.')
    .setDefaultMemberPermissions(0x20), // Gérer le serveur

  async execute(interaction) {
    if (!interaction.memberPermissions?.has('ManageGuild')) {
      return interaction.reply({
        embeds: [baseEmbed({
          color: config.errorColor,
          description: `${EMOJIS.error} Tu n'as pas la permission d'utiliser cette commande.`
        })],
        ephemeral: true
      });
    }

    const pending = getPendingLinks(interaction.guildId);

    if (!pending.length) {
      return interaction.reply({
        embeds: [baseEmbed({
          color: config.successColor,
          title: `${EMOJIS.success}  Aucune demande`,
          description: `${EMOJIS.sparkle} Toutes les liaisons Minecraft sont à jour.`,
          footerText: 'Validation staff'
        })],
        ephemeral: true
      });
    }

    const shown = pending.slice(0, 10);
    const lines = shown.map((entry, i) => formatRequest(entry, i, interaction.guildId));

    if (pending.length > shown.length) {
      lines.push('', `${EMOJIS.info} … et **${pending.length - shown.length}** autre(s) demande(s).`);
    }

    return interaction.reply({
      embeds: [baseEmbed({
        color: config.warningColor,
        author: {
          name: `Nebula • ${interaction.guild.name}`,
          iconURL: interaction.guild.iconURL({ dynamic: true, size: 128 })
        },
        title: `${EMOJIS.shield}  Liaisons en attente (${pending.length})`,
        description: [
          `${EMOJIS.sparkle} Demandes à traiter par le staff.`,
          '',
          DIVIDER,
          ...lines,
          '',
          DIVIDER,
          `${EMOJIS.success} Valider ${EMOJIS.dot} \`/link-approve membre:@pseudo\``,
          `${EMOJIS.error} Refuser ${EMOJIS.dot} \`/link-reject membre:@pseudo raison:...\``
        ].join('\n'),
        footerText: 'Validation staff'
      })],
      ephemeral: true
    });
  }
};
