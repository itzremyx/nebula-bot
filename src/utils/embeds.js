const { EmbedBuilder } = require('discord.js');
const config = require('../config');
const logger = require('./logger');

// Une couleur par intention, le reste reste ardoise.
const THEME = {
  primary: config.embedColor,
  accent: config.accentColor
};

/**
 * Ramène une valeur `timestamp` à une date exploitable.
 *
 * `undefined` (défaut) et `true` (ancien drapeau) donnent l'instant présent,
 * `false` retire l'horodatage. discord.js n'accepte qu'un `Date` ou un nombre
 * de millisecondes : une chaîne ISO est convertie, une valeur inutilisable est
 * signalée puis remplacée par l'instant présent plutôt que de faire échouer
 * toute la réponse Discord.
 */
function resolveTimestamp(value) {
  if (value === false) return null;
  if (value === undefined || value === true) return new Date();

  if (value instanceof Date) {
    if (!Number.isNaN(value.getTime())) return value;
  } else if (typeof value === 'number') {
    if (Number.isFinite(value)) {
      const fromNumber = new Date(value);
      if (!Number.isNaN(fromNumber.getTime())) return fromNumber;
    }
  } else if (typeof value === 'string') {
    const fromString = new Date(value);
    if (!Number.isNaN(fromString.getTime())) return fromString;
  }

  logger.warn(`[embeds] timestamp inutilisable (${String(value)}), remplacé par l'instant présent`);
  return new Date();
}

/**
 * Crée un embed neutre (couleur, footer, horodatage).
 */
function baseEmbed(data = {}) {
  // Le préfixe est ajouté ici : un appelant qui le répète déjà ne produit pas
  // « Nebula • Nebula • … ».
  const footerText = (data.footerText ?? 'Modération').replace(/^Nebula\s*•\s*/i, '');

  const embed = new EmbedBuilder({
    color: data.color ?? config.embedColor,
    footer: {
      text: `Nebula • ${footerText}`,
      iconURL: data.iconURL
    }
  });

  // `timestamp` est une date, jamais un drapeau : passer `true` a discord.js
  // produit l'epoch + 1 ms, affiché « 01/01/1970 01:00 ».
  const timestamp = resolveTimestamp(data.timestamp);
  if (timestamp) embed.setTimestamp(timestamp);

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
  THEME,
  resolveTimestamp
};
