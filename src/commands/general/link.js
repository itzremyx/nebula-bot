const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed, EMOJIS, DIVIDER } = require('../../utils/embeds');
const { resolveProfile, isValidUsername, skinUrl, isCracked } = require('../../utils/minecraft');
const { linkAccount, getLink, getLinkByMCName, isMCNameTakenByOther } = require('../../utils/database');
const config = require('../../config');

/**
 * Notifie le salon de review si configuré. N'échoue jamais.
 */
async function notifyStaff(interaction, profile) {
  if (!config.linkReviewChannelId) return;

  try {
    const channel = await interaction.client.channels.fetch(config.linkReviewChannelId);
    if (!channel?.isTextBased()) return;

    await channel.send({
      embeds: [baseEmbed({
        color: config.warningColor,
        author: { name: 'Nebula • Liaison à valider' },
        title: `${EMOJIS.shield}  Demande de liaison`,
        description: [
          `${interaction.user} demande à relier le pseudo **${profile.name}**,`,
          'déjà réclamé par un autre membre.',
          '',
          DIVIDER,
          `${EMOJIS.info} Membre ${EMOJIS.dot} ${interaction.user.tag} (\`${interaction.user.id}\`)`,
          `${EMOJIS.planet} Pseudo ${EMOJIS.dot} \`${profile.name}\``,
          `${EMOJIS.rocket} Valider ${EMOJIS.dot} \`/link-approve membre:@${interaction.user.username}\``
        ].join('\n'),
        footerText: 'Validation staff'
      })]
    });
  } catch (err) {
    console.error('[link] Notification staff impossible :', err.message);
  }
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('link')
    .setDescription('Relie ton pseudo Minecraft à ton compte Discord.')
    .addStringOption(option =>
      option.setName('pseudo')
        .setDescription('Ton pseudo Minecraft')
        .setRequired(true)
        .setMinLength(3)
        .setMaxLength(16))
    .addUserOption(option =>
      option.setName('membre')
        .setDescription('[Staff] Lier un autre membre à un pseudo')
        .setRequired(false)),

  async execute(interaction) {
    const targetUser = interaction.options.getUser('membre');

    // Lier un autre membre est une action staff
    if (targetUser && !interaction.memberPermissions?.has('ManageGuild')) {
      return interaction.reply({
        embeds: [baseEmbed({
          color: config.errorColor,
          description: `${EMOJIS.error} Seul le staff peut lier un autre membre.`
        })],
        ephemeral: true
      });
    }

    const user = targetUser ?? interaction.user;
    const pseudo = interaction.options.getString('pseudo').trim();

    if (!isValidUsername(pseudo)) {
      return interaction.reply({
        embeds: [baseEmbed({
          color: config.errorColor,
          title: `${EMOJIS.error}  Pseudo invalide`,
          description: [
            'Un pseudo Minecraft contient **3 à 16 caractères** : lettres, chiffres et `_` uniquement.',
            '',
            DIVIDER,
            `${EMOJIS.info} Exemple : \`Steve_74\``
          ].join('\n')
        })],
        ephemeral: true
      });
    }

    const existing = getLink(interaction.guildId, user.id);
    if (existing) {
      const state = existing.status === 'pending'
        ? 'en attente de validation par le staff'
        : 'actif';
      const unlinkCmd = targetUser ? `/unlink membre:@${user.username}` : '/unlink';

      return interaction.reply({
        embeds: [baseEmbed({
          color: config.warningColor,
          title: `${EMOJIS.warn}  Compte déjà lié`,
          description: [
            `${targetUser ? `${user} est` : 'Ton compte Discord est'} déjà relié à **${existing.mcName}** (${state}).`,
            '',
            DIVIDER,
            `${EMOJIS.info} Utilise \`${unlinkCmd}\` pour retirer la liaison.`
          ].join('\n')
        })],
        ephemeral: true
      });
    }

    await interaction.deferReply({ ephemeral: true });

    // En mode premium, on valide auprès de Mojang. En cracké, c'est local.
    let profile = null;
    try {
      profile = await resolveProfile(pseudo);
    } catch (err) {
      return interaction.editReply({
        embeds: [baseEmbed({
          color: config.errorColor,
          title: `${EMOJIS.meteor}  Service Mojang indisponible`,
          description: [
            'Impossible de vérifier ce pseudo pour le moment.',
            '',
            DIVIDER,
            `${EMOJIS.info} Réessaie dans quelques minutes.`
          ].join('\n')
        })]
      });
    }

    if (!profile) {
      return interaction.editReply({
        embeds: [baseEmbed({
          color: config.errorColor,
          title: `${EMOJIS.error}  Pseudo introuvable`,
          description: [
            `Aucun compte Minecraft Java ne porte le pseudo **${pseudo}**.`,
            '',
            DIVIDER,
            `${EMOJIS.info} Sur un serveur premium, seuls les comptes Mojang existants sont acceptés.`
          ].join('\n')
        })]
      });
    }

    // Un autre membre réclame-t-il déjà ce pseudo ?
    // En serveur cracké, le bot ne peut pas prouver qui le possède réellement.
    const taken = getLinkByMCName(interaction.guildId, profile.name);
    const conflicted = isMCNameTakenByOther(interaction.guildId, profile.name, user.id);

    if (conflicted && config.requireLinkApproval && !targetUser) {
      linkAccount(interaction.guildId, user.id, profile.name, profile.mcUuid, {
        verified: false,
        status: 'pending'
      });

      await notifyStaff(interaction, profile);

      return interaction.editReply({
        embeds: [baseEmbed({
          color: config.warningColor,
          author: { name: 'Nebula • Vérification' },
          title: `${EMOJIS.warn}  Pseudo déjà réclamé`,
          description: [
            `Le pseudo **${profile.name}** est déjà utilisé par un autre membre Discord.`,
            '',
            '> Sur un serveur **cracké**, le bot ne peut pas prouver qu\'un joueur',
            '> possède réellement ce pseudo. Ta demande est transmise au **staff**.',
            '',
            DIVIDER,
            `${EMOJIS.planet} **Pseudo** ${EMOJIS.dot} \`${profile.name}\``,
            `${EMOJIS.info} **Statut** ${EMOJIS.dot} En attente de validation`,
            '',
            `${EMOJIS.moon} Utilise \`/whois\` pour vérifier ta demande plus tard.`
          ].join('\n'),
          footerText: 'Vérification des comptes'
        })]
      });
    }

    // Le staff lie directement : liaison validée d'office
    const staffOverride = Boolean(targetUser);
    const trusted = profile.verified || staffOverride;

    linkAccount(interaction.guildId, user.id, profile.name, profile.mcUuid, {
      verified: trusted,
      status: trusted ? 'verified' : 'linked'
    });

    const conflictNote = conflicted
      ? `${EMOJIS.warn} **Attention :** ce pseudo est déjà réclamé par <@${taken.userId}>, dont la liaison reste prioritaire.`
      : null;

    return interaction.editReply({
      embeds: [baseEmbed({
        color: config.successColor,
        author: {
          name: `Nebula • ${interaction.guild.name}`,
          iconURL: interaction.guild.iconURL({ dynamic: true, size: 128 })
        },
        title: isCracked()
          ? `${EMOJIS.success}  Pseudo enregistré`
          : `${EMOJIS.success}  Compte Minecraft lié`,
        description: [
          targetUser && targetUser.id !== interaction.user.id
            ? `${EMOJIS.sparkle} Le compte de ${user} est relié à **${profile.name}**.`
            : `${EMOJIS.sparkle} Ton compte est relié à **${profile.name}**.`,
          '',
          DIVIDER,
          `${EMOJIS.planet} **Pseudo** ${EMOJIS.dot} \`${profile.name}\``,
          `${EMOJIS.comet} **UUID ${isCracked() ? 'hors-ligne' : 'Mojang'}** ${EMOJIS.dot} \`${profile.uuidFormatted}\``,
          '',
          profile.verified
            ? `${EMOJIS.shield} **Identité** ${EMOJIS.dot} Vérifiée par Mojang`
            : staffOverride
              ? `${EMOJIS.shield} **Identité** ${EMOJIS.dot} Validée par le staff`
              : `${EMOJIS.info} **Identité** ${EMOJIS.dot} Non vérifiable (serveur cracké)`,
          conflictNote,
          '',
          `${EMOJIS.info} Consulte la liaison avec \`/whois\`.`
        ].filter(Boolean).join('\n'),
        thumbnail: skinUrl(profile.uuid, profile.verified),
        footerText: 'Liaison Minecraft'
      })]
    });
  }
};
