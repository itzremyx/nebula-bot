const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { baseEmbed } = require('../../utils/embeds');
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
          name: `${guild.name}`,
          iconURL: guild.iconURL({ dynamic: true, size: 128 })
        },
        title: `❌ Liaison refusée`,
        description: [
          `Ta demande de liaison avec le pseudo **${mcName}** a été refusée.`,
          '',
          `**Raison** · ${reason ?? 'Non précisée'}`,
          '',
          `Tu peux nous contacter via un ticket pour en discuter.`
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
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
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
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
      return interaction.reply({
        embeds: [baseEmbed({
          color: config.errorColor,
          title: `❌ Tu n'as pas la permission d'utiliser cette commande.`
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
          title: `⚠️ Aucune liaison`,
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
          title: `⚠️ Rien à refuser`,
          description: [
            `La liaison de ${target} avec **${link.mcName}** n'est pas en attente.`,
            '',
            `Pour retirer une liaison active, utilise \`/unlink membre:@${target.username}\`.`
          ].join('\n'),
          footerText: 'Validation staff'
        })],
        ephemeral: true
      });
    }

    // Seul point d'attente entre la lecture du statut et l'écriture.
    await interaction.deferReply({ ephemeral: true });

    if (!rejectLink(interaction.guildId, target.id)) {
      return interaction.editReply({
        embeds: [baseEmbed({
          color: config.warningColor,
          title: `⚠️ Demande déjà traitée`,
          description: `La demande de ${target} a été traitée par un autre membre du staff entre-temps.`,
          footerText: 'Validation staff'
        })]
      });
    }

    await notifyMember(interaction.client, target.id, link.mcName, interaction.guild, reason);

    return interaction.editReply({
      embeds: [baseEmbed({
        color: config.successColor,
        title: `✅ Demande refusée`,
        description: [
          `La demande de ${target} pour le pseudo **${link.mcName}** a été refusée et retirée.`,
          '',
          `**Raison** · ${reason ?? 'Non précisée'}`,
          '',
          `${target} a été prévenu par message privé.`
        ].join('\n'),
        footerText: 'Validation staff'
      })]
    });
  }
};
