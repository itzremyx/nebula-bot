const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed, EMOJIS, THEME, DIVIDER } = require('../../utils/embeds');
const { fetchMinecraftProfile, isValidUsername, skinUrl } = require('../../utils/minecraft');
const { linkAccount, getLink, getLinkByMCName } = require('../../utils/database');
const config = require('../../config');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('link')
    .setDescription('Relie ton compte Minecraft à ton compte Discord.')
    .addStringOption(option =>
      option.setName('pseudo')
        .setDescription('Ton pseudo Minecraft (Java Edition)')
        .setRequired(true)
        .setMinLength(3)
        .setMaxLength(16)),

  async execute(interaction) {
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

    const existing = getLink(interaction.guildId, interaction.user.id);
    if (existing) {
      return interaction.reply({
        embeds: [baseEmbed({
          color: config.warningColor,
          title: `${EMOJIS.warn}  Compte déjà lié`,
          description: [
            `Ton Discord est déjà relié à **${existing.mcName}**.`,
            '',
            DIVIDER,
            `${EMOJIS.info} Utilise \`/unlink\` pour retirer la liaison avant d'en créer une nouvelle.`
          ].join('\n')
        })],
        ephemeral: true
      });
    }

    const taken = getLinkByMCName(interaction.guildId, pseudo);
    if (taken && taken.userId !== interaction.user.id) {
      return interaction.reply({
        embeds: [baseEmbed({
          color: config.errorColor,
          title: `${EMOJIS.error}  Pseudo déjà pris`,
          description: [
            `Le pseudo **${pseudo}** est déjà lié à un autre membre du serveur.`,
            '',
            DIVIDER,
            `${EMOJIS.lock} Si c'est une erreur, contacte un membre du staff via \`/setup\` → **Panel de tickets**.`
          ].join('\n')
        })],
        ephemeral: true
      });
    }

    await interaction.deferReply({ ephemeral: true });

    let profile = null;
    try {
      profile = await fetchMinecraftProfile(pseudo);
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
            `${EMOJIS.info} Vérifie l'orthographe. Les comptes **Bedrock** ne sont pas reconnus.`
          ].join('\n')
        })]
      });
    }

    linkAccount(interaction.guildId, interaction.user.id, profile.name, profile.uuid);

    return interaction.editReply({
      embeds: [baseEmbed({
        color: config.successColor,
        author: {
          name: `Nebula • ${interaction.guild.name}`,
          iconURL: interaction.guild.iconURL({ dynamic: true, size: 128 })
        },
        title: `${EMOJIS.success}  Compte Minecraft lié`,
        description: [
          `${EMOJIS.sparkle} Ton compte est désormais relié à **${profile.name}**.`,
          '',
          DIVIDER,
          `${EMOJIS.planet} **Pseudo** ${EMOJIS.dot} \`${profile.name}\``,
          `${EMOJIS.comet} **UUID** ${EMOJIS.dot} \`${profile.uuidFormatted}\``,
          '',
          `${EMOJIS.info} Consulte la liaison avec \`/whois\`.`
        ].join('\n'),
        thumbnail: skinUrl(profile.uuid),
        footerText: 'Liaison Minecraft'
      })]
    });
  }
};
