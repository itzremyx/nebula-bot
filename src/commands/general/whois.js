const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed, EMOJIS, THEME, DIVIDER } = require('../../utils/embeds');
const { getLink, getLinkByMCName, getXP, getXPRank } = require('../../utils/database');
const { skinUrl, isValidUsername } = require('../../utils/minecraft');
const config = require('../../config');

/**
 * Construit l'embed d'une liaison.
 */
function buildWhoisEmbed(guild, entry, discordUser, xp, rank) {
  const fields = [
    { name: `${EMOJIS.planet} Pseudo`, value: `\`${entry.mcName}\``, inline: true },
    { name: `${EMOJIS.dot} Discord`, value: discordUser ? `<@${discordUser.id}>` : '*Membre parti*', inline: true },
    { name: `${EMOJIS.comet} UUID`, value: `\`${entry.mcUuid ?? 'inconnu'}\``, inline: false }
  ];

  if (xp) {
    fields.push(
      { name: `${EMOJIS.star} Niveau`, value: `\`${xp.level}\``, inline: true },
      { name: `${EMOJIS.chart} XP`, value: `\`${xp.xp}\``, inline: true },
      { name: `${EMOJIS.rocket} Classement`, value: `\`#${rank}\``, inline: true }
    );
  }

  if (entry.linkedAt) {
    fields.push({
      name: `${EMOJIS.calendar} Lié depuis`,
      value: `<t:${Math.floor(new Date(entry.linkedAt).getTime() / 1000)}:R>`,
      inline: false
    });
  }

  return baseEmbed({
    color: THEME.glow,
    author: {
      name: `Nebula • Profil Minecraft`,
      iconURL: guild.iconURL({ dynamic: true, size: 128 })
    },
    title: `${EMOJIS.galaxy}  ${entry.mcName}`,
    description: [
      `${EMOJIS.sparkle} Fiche du joueur sur **${guild.name}**.`,
      '',
      DIVIDER
    ].join('\n'),
    fields,
    thumbnail: skinUrl(entry.mcUuid),
    footerText: 'Profils galactiques'
  });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('whois')
    .setDescription('Affiche le profil Minecraft d\'un membre (pseudo ou membre Discord).')
    .addStringOption(option =>
      option.setName('pseudo')
        .setDescription('Pseudo Minecraft à rechercher')
        .setMinLength(3)
        .setMaxLength(16))
    .addUserOption(option =>
      option.setName('membre')
        .setDescription('Membre Discord dont voir le compte Minecraft')),

  async execute(interaction) {
    const pseudo = interaction.options.getString('pseudo');
    const target = interaction.options.getUser('membre');

    if (!pseudo && !target) {
      return interaction.reply({
        embeds: [baseEmbed({
          color: config.warningColor,
          description: `${EMOJIS.warn} Renseigne un **pseudo** ou un **membre**.`
        })],
        ephemeral: true
      });
    }

    if (pseudo && !isValidUsername(pseudo)) {
      return interaction.reply({
        embeds: [baseEmbed({
          color: config.errorColor,
          description: `${EMOJIS.error} Pseudo Minecraft invalide (3 à 16 caractères, lettres/chiffres/\`_\`).`
        })],
        ephemeral: true
      });
    }

    const entry = pseudo
      ? getLinkByMCName(interaction.guildId, pseudo)
      : getLink(interaction.guildId, target.id);

    if (!entry) {
      return interaction.reply({
        embeds: [baseEmbed({
          color: config.errorColor,
          title: `${EMOJIS.error}  Aucune liaison`,
          description: [
            pseudo
              ? `Le pseudo **${pseudo}** n'est relié à aucun membre du serveur.`
              : `${target} n'a pas relié de compte Minecraft.`,
            '',
            DIVIDER,
            `${EMOJIS.info} La commande est \`/link <pseudo>\`.`
          ].join('\n')
        })],
        ephemeral: true
      });
    }

    const discordUser = await interaction.client.users.fetch(entry.userId).catch(() => null);
    const xp = discordUser ? getXP(entry.userId, interaction.guildId) : null;
    const rank = xp && xp.xp > 0 ? getXPRank(interaction.guildId, entry.userId) : null;

    await interaction.reply({
      embeds: [buildWhoisEmbed(interaction.guild, entry, discordUser, xp, rank)]
    });
  }
};
