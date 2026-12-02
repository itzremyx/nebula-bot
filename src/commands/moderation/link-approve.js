const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed, EMOJIS, DIVIDER } = require('../../utils/embeds');
const { approveLink, getLink, getLinkByMCName } = require('../../utils/database');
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
          name: `Nebula • ${guild.name}`,
          iconURL: guild.iconURL({ dynamic: true, size: 128 })
        },
        title: `${EMOJIS.success}  Liaison validée`,
        description: [
          `Le staff a validé ta liaison avec le pseudo **${mcName}**.`,
          '',
          DIVIDER,
          `${EMOJIS.shield} **Statut** ${EMOJIS.dot} Vérifié par le staff`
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
    .setDefaultMemberPermissions(0x20) // Gérer le serveur
    .addUserOption(option =>
      option.setName('membre')
        .setDescription('Membre dont valider la liaison')
        .setRequired(true)),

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
          title: `${EMOJIS.warn}  Rien à valider`,
          description: [
            `La liaison de ${target} avec **${link.mcName}** n'est pas en attente.`,
            '',
            DIVIDER,
            `${EMOJIS.info} **Statut actuel** ${EMOJIS.dot} ${link.status === 'verified' ? 'Vérifié' : 'Relié'}`
          ].join('\n'),
          footerText: 'Validation staff'
        })],
        ephemeral: true
      });
    }

    approveLink(interaction.guildId, target.id);

    // Le pseudo peut déjà appartenir à quelqu'un d'autre validé avant cette demande
    const owner = getLinkByMCName(interaction.guildId, link.mcName);
    const stillYours = owner && owner.userId === target.id;

    await notifyMember(interaction.client, target.id, link.mcName, interaction.guild);

    return interaction.reply({
      embeds: [baseEmbed({
        color: config.successColor,
        title: `${EMOJIS.success}  Liaison validée`,
        description: [
          `La liaison de ${target} avec **${link.mcName}** est maintenant vérifiée.`,
          '',
          DIVIDER,
          `${EMOJIS.planet} **Pseudo** ${EMOJIS.dot} \`${link.mcName}\``,
          `${EMOJIS.info} **Statut** ${EMOJIS.dot} Vérifié`,
          stillYours
            ? null
            : `${EMOJIS.warn} **Attention** ${EMOJIS.dot} ce pseudo est aussi validé pour <@${owner.userId}> : le staff doit trancher.`,
          '',
          `${EMOJIS.moon} ${target} a été prévenu par message privé.`
        ].filter(Boolean).join('\n'),
        footerText: 'Validation staff'
      })],
      ephemeral: true
    });
  }
};
