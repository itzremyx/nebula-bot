const {
  ChannelType,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
} = require('discord.js');

// CategoryType n'existe pas en v14, on utilise ChannelType.GuildCategory directement
const { baseEmbed, EMOJIS } = require('./embeds');
const { createTicket } = require('./database');
const config = require('../config');

/**
 * Catégories de tickets disponibles.
 */
const CATEGORIES = [
  { id: 'stuff', label: '🧰 Stuff', description: 'Problème d\'objets, stuff, inventaire' },
  { id: 'joueurs', label: '👥 Joueurs', description: 'Signalement joueur, conflit, comportement' },
  { id: 'partenariat', label: '🤝 Partenariat', description: 'Demande de partenariat serveur' },
  { id: 'autre', label: '❓ Autre', description: 'Autre question ou demande' }
];

/**
 * Crée le panel de tickets avec les boutons de catégories.
 */
async function createPanel(channel) {
  const embed = new EmbedBuilder()
    .setColor(0x7c3aed)
    .setTitle(`${EMOJIS.galaxy} Panel de tickets - Nebula`)
    .setDescription(
      'Bienvenue sur le système de support du serveur. '
      + 'Choisissez une catégorie ci-dessous pour ouvrir un ticket. '
      + 'Un membre du staff vous prendra en charge dans votre salon privé.'
    )
    .addFields(
      CATEGORIES.map(c => ({
        name: c.label,
        value: c.description,
        inline: true
      }))
    )
    .setTimestamp()
    .setFooter({ text: 'Nebula • Support stellaire' });

  const row = new ActionRowBuilder();
  CATEGORIES.forEach(c => {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`ticket_${c.id}`)
        .setLabel(c.label)
        .setStyle(ButtonStyle.Primary)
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
    permissionOverwrites: [
      {
        id: guild.roles.everyone,
        deny: [PermissionFlagsBits.ViewChannel]
      },
      {
        id: user.id,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages]
      },
      {
        id: guild.members.me.id,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageMessages]
      }
    ]
  });

  // Enregistrer en base
  createTicket(ticketChannel.id, guild.id, user.id, categoryObj.label);

  // Embed de bienvenue dans le ticket
  const embed = new EmbedBuilder()
    .setColor(0x7c3aed)
    .setTitle(`${EMOJIS.ticket} Ticket ouvert`)
    .setDescription(`Bonjour ${user}, un membre du staff va prendre en charge votre demande.\n\n**Catégorie:** ${categoryObj.label}\n**Utilisateur:** <@${user.id}>`)
    .addFields([
      { name: '📋 Description', value: 'Décrivez votre problème ou demande ci-dessous. Le staff vous répondra dès que possible.' },
      { name: '🔒 Fermeture', value: 'Utilisez \`/ticket-close\` pour fermer ce ticket lorsque votre problème est résolu.' }
    ])
    .setTimestamp()
    .setFooter({ text: 'Nebula • Support stellaire' });

  await ticketChannel.send({
    content: `<@${user.id}>`,
    embeds: [embed]
  });

  // Confirmer à l'utilisateur via interaction
  if (interaction) {
    await interaction.reply({
      content: `Votre ticket a été créé : <#${ticketChannel.id}>`,
      ephemeral: true
    });
  }

  return ticketChannel;
}

module.exports = { createPanel, createTicketChannel, CATEGORIES };
