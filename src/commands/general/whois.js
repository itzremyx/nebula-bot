const { SlashCommandBuilder } = require('discord.js');
const { baseEmbed, THEME } = require('../../utils/embeds');
const { getLink, getLinkByMCName, getLinksByMCName, getXP, getXPRank } = require('../../utils/database');
const { skinUrl, isValidUsername } = require('../../utils/minecraft');
const config = require('../../config');

// Libellé et couleur du statut d'une liaison
const STATUS_LABEL = {
  verified: { label: 'Vérifié', color: config.successColor },
  linked: { label: 'Enregistré', color: THEME.accent },
  pending: { label: 'En attente de validation', color: config.warningColor }
};

/**
 * Construit l'embed d'une liaison.
 * `others` : autres membres réclamant le même pseudo (conflit).
 */
function buildWhoisEmbed(guild, entry, discordUser, xp, rank, others = []) {
  const status = STATUS_LABEL[entry.status] ?? STATUS_LABEL.linked;

  const fields = [
    { name: `Pseudo`, value: `\`${entry.mcName}\``, inline: true },
    { name: `Discord`, value: discordUser ? `<@${discordUser.id}>` : '*Membre parti*', inline: true },
    { name: 'Statut', value: status.label, inline: true },
    { name: `UUID`, value: `\`${entry.mcUuid ?? 'inconnu'}\``, inline: false }
  ];

  if (xp) {
    fields.push(
      { name: `Niveau`, value: `\`${xp.level}\``, inline: true },
      { name: `XP`, value: `\`${xp.xp}\``, inline: true },
      { name: `Classement`, value: `\`#${rank}\``, inline: true }
    );
  }

  if (entry.linkedAt) {
    fields.push({
      name: `Lié depuis`,
      value: `<t:${Math.floor(new Date(entry.linkedAt).getTime() / 1000)}:R>`,
      inline: false
    });
  }

  if (others.length) {
    fields.push({
      name: `Pseudo réclamé par ${others.length + 1} membres`,
      value: [
        'En serveur **cracké**, le bot ne peut pas prouver qui possède ce pseudo.',
        ...others.map(o => `> · <@${o.userId}> · ${STATUS_LABEL[o.status]?.label ?? o.status}`),
        `Le staff tranche avec \`/link-approve\` ou \`/link-reject\`.`
      ].join('\n'),
      inline: false
    });
  }

  return baseEmbed({
    color: status.color,
    author: {
      name: 'Profil Minecraft',
      iconURL: guild.iconURL({ dynamic: true, size: 128 })
    },
    title: entry.mcName,
    description: `Fiche du joueur sur **${guild.name}**.`,
    fields,
    thumbnail: skinUrl(entry.mcUuid, entry.verified),
    footerText: 'Profil Minecraft'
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
          title: `⚠️ Renseigne un **pseudo** ou un **membre**.`
        })],
        ephemeral: true
      });
    }

    if (pseudo && !isValidUsername(pseudo)) {
      return interaction.reply({
        embeds: [baseEmbed({
          color: config.errorColor,
          title: `❌ Pseudo Minecraft invalide (3 à 16 caractères, lettres/chiffres/\`_\`).`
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
          title: `❌ Aucune liaison`,
          description: [
            pseudo
              ? `Le pseudo **${pseudo}** n'est relié à aucun membre du serveur.`
              : `${target} n'a pas relié de compte Minecraft.`,
            '',
            `La commande est \`/link <pseudo>\`.`
          ].join('\n')
        })],
        ephemeral: true
      });
    }

    // Autres membres réclamant le même pseudo (conflit en serveur cracké)
    const others = getLinksByMCName(interaction.guildId, entry.mcName)
      .filter(row => row.userId !== entry.userId);

    const discordUser = await interaction.client.users.fetch(entry.userId).catch(() => null);
    const xp = discordUser ? getXP(entry.userId, interaction.guildId) : null;
    const rank = xp && xp.xp > 0 ? getXPRank(interaction.guildId, entry.userId) : null;

    await interaction.reply({
      embeds: [buildWhoisEmbed(interaction.guild, entry, discordUser, xp, rank, others)]
    });
  }
};
