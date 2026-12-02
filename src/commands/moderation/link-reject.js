const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed, EMOJIS, DIVIDER } = require('../../utils/embeds');
const { rejectLink, getLink } = require('../../utils/database');
const config = require('../../config');

/**
 * Prévient le membre du refus. N'échoue jamais.
 */
async function notifyMember(client, userId, mcName, guild, reason) {
  try {
    const user = await client.users.fetch(userId);
    await user.send({
      embeds: [baseEmbed({
        color: config.errorColor,
        author: {
          name: `Nebula • ${guild.name}`,
          iconURL: guild.iconURL({ dynamic: true, size: 128 })
        },
        title: `${EMOJIS.error}  Liaison refusée`,
        description: [
          `Ta demande de liaison avec le pseudo **${mcName}** a été refusée.`,
          '',
          DIVIDER,
          `${EMOJIS.info} **Raison** ${EMOJIS.dot} ${reason ?? 'Non précisée'}`,
          '',
          `${EMOJIS.moon} Tu peux nous contacter via un ticket pour en discuter.`
        ].join('\n'),
        footerText: 'Vérification des comptes'
      })]
    });
  } catch (err) {
    console.error('[link-reject] MP impossible :', err.message);
  }
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('link-reject')
    .setDescription('[Staff] Refuse une demande de liaison Minecraft en attente.')
    .setDefaultMemberPermissions(0x20) // Gérer le serveur
    .addUserOption(option =>
      option.setName('membre')
        .setDescription('Membre dont refuser la liaison')
        .setRequired(true))
    .addStringOption(option =>
      option.setName('raison')
        .setDescription('Raison communiquée au membre')
        .setRequired(false)
        .setMaxLength(300)),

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

    const target = interaction.options.getUser('membre');
    const reason = interaction.options.getString('raison')?.trim() || null;
    const link = getLink(interaction.guildId, target.id);

    if (!link) {
      return interaction.reply({
        embeds: [baseEmbed({
          color: config.warningColor,
          title: `${EMOJIS.warn}  Aucune liaison`,
          description: `${target} n'a aucune liaison Minecraft enregistrée.`,
          footerText: 'Validation staff'
        })],
        ephemeral: true
      });
    }

    if (link.status !== 'pending') {
      return interaction.reply({
        embeds: [baseEmbed({
          color: config.warningColor,
          title: `${EMOJIS.warn}  Rien à refuser`,
          description: [
            `La liaison de ${target} avec **${link.mcName}** n'est pas en attente.`,
            '',
            DIVIDER,
            `${EMOJIS.info} Pour retirer une liaison active, utilise \`/unlink membre:@${target.username}\`.`
          ].join('\n'),
          footerText: 'Validation staff'
        })],
        ephemeral: true
      });
    }

    rejectLink(interaction.guildId, target.id);
    await notifyMember(interaction.client, target.id, link.mcName, interaction.guild, reason);

    return interaction.reply({
      embeds: [baseEmbed({
        color: config.successColor,
        title: `${EMOJIS.success}  Demande refusée`,
        description: [
          `La demande de ${target} pour le pseudo **${link.mcName}** a été refusée et retirée.`,
          '',
          DIVIDER,
          `${EMOJIS.info} **Raison** ${EMOJIS.dot} ${reason ?? 'Non précisée'}`,
          '',
          `${EMOJIS.moon} ${target} a été prévenu par message privé.`
        ].join('\n'),
        footerText: 'Validation staff'
      })],
      ephemeral: true
    });
  }
};
