const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { baseEmbed } = require('../../utils/embeds');
const { approveLink, getLink, demoteOtherClaims } = require('../../utils/database');
const config = require('../../config');

/**
 * Prévient le membre que sa demande a été validée. N'échoue jamais.
 */
async function notifyMember(client, userId, mcName, guild) {
  try {
    const user = await client.users.fetch(userId);
    await user.send({
      embeds: [baseEmbed({
        color: config.successColor,
        author: {
          name: `${guild.name}`,
          iconURL: guild.iconURL({ dynamic: true, size: 128 })
        },
        title: `✅ Liaison validée`,
        description: [
          `Le staff a validé ta liaison avec le pseudo **${mcName}**.`,
          '',
          `**Statut** · Vérifié par le staff`
        ].join('\n'),
        footerText: 'Vérification des comptes'
      })]
    });
  } catch (err) {
    console.error('[link-approve] MP impossible :', err.message);
  }
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('link-approve')
    .setDescription('[Staff] Valide une demande de liaison Minecraft en attente.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addUserOption(option =>
      option.setName('membre')
        .setDescription('Membre dont valider la liaison')
        .setRequired(true)),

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
          title: `⚠️ Rien à valider`,
          description: [
            `La liaison de ${target} avec **${link.mcName}** n'est pas en attente.`,
            '',
            `**Statut actuel** · ${link.status === 'verified' ? 'Vérifié' : 'Relié'}`
          ].join('\n'),
          footerText: 'Validation staff'
        })],
        ephemeral: true
      });
    }

    // Seul point d'attente entre la lecture du statut et l'écriture : un autre
    // staff peut trancher entre-temps, d'où la vérification du résultat.
    await interaction.deferReply({ ephemeral: true });

    if (!approveLink(interaction.guildId, target.id)) {
      return interaction.editReply({
        embeds: [baseEmbed({
          color: config.warningColor,
          title: `⚠️ Demande déjà traitée`,
          description: `La demande de ${target} a été traitée par un autre membre du staff entre-temps.`,
          footerText: 'Validation staff'
        })]
      });
    }

    // Le pseudo peut déjà être validé pour quelqu'un d'autre : on rétrograde
    // l'ancien détenteur plutôt que de laisser deux propriétaires.
    const demoted = demoteOtherClaims(interaction.guildId, link.mcName, target.id);

    await notifyMember(interaction.client, target.id, link.mcName, interaction.guild);

    const lines = [
      `La liaison de ${target} avec **${link.mcName}** est maintenant vérifiée.`,
      '',
      `**Pseudo** · \`${link.mcName}\``,
      `**Statut** · Vérifié`
    ];

    if (demoted.length) {
      lines.push(
        `⚠️ **Ancien détenteur** · <@${demoted[0]}> n'est plus vérifié sur ce pseudo`
      );
    }

    lines.push('', `${target} a été prévenu par message privé.`);

    return interaction.editReply({
      embeds: [baseEmbed({
        color: config.successColor,
        title: `✅ Liaison validée`,
        description: lines.join('\n'),
        footerText: 'Validation staff'
      })]
    });
  }
};
