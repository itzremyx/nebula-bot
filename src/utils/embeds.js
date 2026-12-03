const { EmbedBuilder } = require('discord.js');
const config = require('../config');

// Une couleur par intention, le reste reste ardoise.
const THEME = {
  primary: config.embedColor,
  accent: config.accentColor
};

/**
 * Crée un embed neutre (couleur, footer, horodatage).
 */
function baseEmbed(data = {}) {
  const embed = new EmbedBuilder({
    color: data.color ?? config.embedColor,
    timestamp: data.timestamp ?? true,
    footer: {
      text: `Nebula • ${data.footerText ?? 'Modération'}`,
      iconURL: data.iconURL
    }
  });

  if (data.title) embed.setTitle(data.title);
  if (data.description) embed.setDescription(data.description);
  if (data.fields) embed.addFields(data.fields);
  if (data.thumbnail) embed.setThumbnail(data.thumbnail);
  if (data.image) embed.setImage(data.image);
  if (data.url) embed.setURL(data.url);
  if (data.author) embed.setAuthor(data.author);

  return embed;
}

/**
 * Embed dédié aux logs de modération.
 */
function modLogEmbed(data) {
  const fields = [
    { name: 'Membre', value: `${data.target.tag} (\`${data.target.id}\`)`, inline: true },
    { name: 'Modérateur', value: `${data.moderator.tag} (\`${data.moderator.id}\`)`, inline: true },
    { name: 'Raison', value: data.reason ?? 'Aucune raison fournie' }
  ];

  if (data.duration) {
    fields.push({ name: 'Durée', value: data.duration, inline: true });
  }
  if (data.channel) {
    fields.push({ name: 'Salon', value: `<#${data.channel}>` });
  }

  return baseEmbed({
    title: data.action,
    color: data.color ?? config.embedColor,
    fields
  });
}

module.exports = {
  baseEmbed,
  modLogEmbed,
  THEME
};
