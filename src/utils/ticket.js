const {
  ChannelType,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
} = require('discord.js');

const { baseEmbed, EMOJIS, THEME, DIVIDER } = require('./embeds');
const { createTicket, getOpenTickets, closeTicket } = require('./database');
const config = require('../config');

/**
 * Catégories de tickets disponibles.
 */
const CATEGORIES = [
  {
    id: 'stuff',
    label: '🧰 Stuff',
    description: 'Objets perdus, inventaire, échanges',
    emoji: '🧰',
    style: ButtonStyle.Primary
  },
  {
    id: 'joueurs',
    label: '👥 Joueurs',
    description: 'Signalement, conflit, comportement',
    emoji: '👥',
    style: ButtonStyle.Primary
  },
  {
    id: 'partenariat',
    label: '🤝 Partenariat',
    description: 'Demande de partenariat serveur',
    emoji: '🤝',
    style: ButtonStyle.Secondary
  },
  {
    id: 'autre',
    label: '❓ Autre',
    description: 'Toute autre question ou demande',
    emoji: '❓',
    style: ButtonStyle.Secondary
  }
];

/**
 * Crée le panel de tickets avec les boutons de catégories.
 */
async function createPanel(channel) {
  const embed = baseEmbed({
    color: THEME.accent,
    author: { name: 'Nebula • Centre de support' },
    title: `${EMOJIS.galaxy}  Support du serveur`,
    description: [
      `${EMOJIS.star} Bienvenue dans le **centre de support** de Nebula.`,
      '',
      'Choisis la catégorie qui correspond à ta demande ci-dessous.',
      'Un salon privé sera créé rien que pour toi et le staff.',
      '',
      DIVIDER
    ].join('\n'),
    fields: CATEGORIES.map(c => ({
      name: c.label,
      value: `\`${c.description}\``,
      inline: true
    })),
    footerText: 'Support stellaire • Ouvert 24/7',
    thumbnail: channel.guild.iconURL({ dynamic: true, size: 256 })
  });

  embed.addFields({
    name: `${EMOJIS.lock} Confidentialité`,
    value: '> Ton ticket est visible uniquement par toi et l\'équipe du serveur.',
    inline: false
  });

  const row = new ActionRowBuilder();
  CATEGORIES.forEach((c, i) => {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`ticket_${c.id}`)
        .setLabel(c.label)
        .setEmoji(c.emoji)
        .setStyle(c.style)
    );
  });

  await channel.send({ embeds: [embed], components: [row] });
}

/**
 * Crée un salon de ticket privé pour un utilisateur.
 */
async function createTicketChannel(guild, user, category, interaction) {
  const categoryObj = CATEGORIES.find(c => c.id === category);
  if (!categoryObj) return null;

  // Un seul ticket ouvert par membre à la fois
  const open = getOpenTickets(guild.id, user.id);
  if (open.length) {
    // Nettoyer les tickets dont le salon a été supprimé manuellement
    let live = null;
    for (const entry of open) {
      if (guild.channels.cache.has(entry.channelId)) {
        if (!live) live = entry;
      } else {
        closeTicket(entry.channelId);
      }
    }

    if (live) {
      if (interaction) {
        await interaction.reply({
          embeds: [baseEmbed({
            color: config.warningColor,
            title: `${EMOJIS.warn}  Ticket déjà ouvert`,
            description: [
              `Tu as déjà un ticket en cours : <#${live.channelId}>.`,
              '',
              DIVIDER,
              `${EMOJIS.info} Ferme-le avec \`/ticket-close\` avant d'en ouvrir un nouveau.`
            ].join('\n')
          })],
          ephemeral: true
        });
      }
      return null;
    }
  }

  // Chercher ou créer une catégorie "Tickets"
  let ticketCategory = guild.channels.cache.find(
    c => c.type === ChannelType.GuildCategory && c.name === 'Tickets'
  );
  if (!ticketCategory) {
    ticketCategory = await guild.channels.create({
      name: 'Tickets',
      type: ChannelType.GuildCategory,
      permissionOverwrites: [
        {
          id: guild.roles.everyone,
          deny: [PermissionFlagsBits.ViewChannel]
        },
        {
          id: guild.members.me.id,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ManageChannels]
        }
      ]
    });
  }

  const channelName = `ticket-${user.username.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;

  const ticketChannel = await guild.channels.create({
    name: channelName,
    type: ChannelType.GuildText,
    parent: ticketCategory.id,
    topic: `Ticket de ${user.tag} • ${categoryObj.label}`,
    permissionOverwrites: [
      {
        id: guild.roles.everyone,
        deny: [PermissionFlagsBits.ViewChannel]
      },
      {
        id: user.id,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory]
      },
      {
        id: guild.members.me.id,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageMessages]
      }
    ]
  });

  // Enregistrer en base
  createTicket(ticketChannel.id, guild.id, user.id, categoryObj.label);

  // Embed d'ouverture dans le ticket
  const embed = baseEmbed({
    color: THEME.accent,
    author: { name: 'Nebula • Support', iconURL: guild.iconURL({ dynamic: true }) },
    title: `${EMOJIS.ticket}  Ticket ouvert`,
    description: [
      `Bonjour ${user}, merci d'avoir ouvert un ticket.`,
      '',
      `${EMOJIS.star} **Catégorie** ${EMOJIS.dot} ${categoryObj.label}`,
      `${EMOJIS.planet} **Ouvert par** ${EMOJIS.dot} ${user}`,
      `${EMOJIS.calendar} **Créé le** ${EMOJIS.dot} <t:${Math.floor(Date.now() / 1000)}:f>`,
      '',
      DIVIDER,
      'Décris ta demande ci-dessous, un membre du staff te répondra très vite.'
    ].join('\n'),
    fields: [
      {
        name: `${EMOJIS.lock} Fermeture`,
        value: 'Utilise `/ticket-close` une fois ta demande résolue.',
        inline: true
      },
      {
        name: `${EMOJIS.wave} Patience`,
        value: 'Tout abus de ticket peut entraîner une sanction.',
        inline: true
      }
    ],
    footerText: 'Support stellaire'
  });

  await ticketChannel.send({
    content: `<@${user.id}>`,
    embeds: [embed]
  });

  // Confirmer à l'utilisateur via interaction
  if (interaction) {
    await interaction.reply({
      embeds: [baseEmbed({
        color: config.successColor,
        title: `${EMOJIS.success} Ticket créé`,
        description: `Ton salon privé : <#${ticketChannel.id}>\n\nLe staff arrive !`
      })],
      ephemeral: true
    });
  }

  return ticketChannel;
}

module.exports = { createPanel, createTicketChannel, CATEGORIES };
