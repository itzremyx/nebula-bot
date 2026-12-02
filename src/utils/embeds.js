const { EmbedBuilder } = require('discord.js');
const config = require('../config');

const EMOJIS = {
  success: '✅',
  error: '❌',
  warn: '⚠️',
  info: 'ℹ️',
  star: '⭐',
  sparkle: '✨',
  galaxy: '🌌',
  planet: '🪐',
  meteor: '☄️',
  moon: '🌙',
  comet: '🌠',
  rocket: '🚀',
  ticket: '🎫',
  lock: '🔒',
  shield: '🛡️',
  calendar: '📅',
  chart: '📊',
  gear: '⚙️',
  bell: '🔔',
  wave: '👋',
  dot: '•'
};

// Palette galaxie
const THEME = {
  primary: config.embedColor, // violette galaxie
  accent: 0x7c3aed,
  glow: 0xa855f7,
  deep: 0x312e81,
  night: 0x0f172a
};

// Séparateur visuel réutilisable
const DIVIDER = '▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬';

/**
 * Crée un embed avec le thème galaxie (couleur, footer, horodatage).
 */
function baseEmbed(data = {}) {
  const embed = new EmbedBuilder({
    color: data.color ?? config.embedColor,
    timestamp: data.timestamp ?? true,
    footer: {
      text: `Nebula • ${data.footerText ?? 'Modération stellaire'}`,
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
 * Embed de succès standard.
 */
function successEmbed(title, description) {
  return baseEmbed({
    color: config.successColor,
    title: `${EMOJIS.success} ${title}`,
    description
  });
}

/**
 * Embed d'erreur standard.
 */
function errorEmbed(description, title = 'Oups') {
  return baseEmbed({
    color: config.errorColor,
    title: `${EMOJIS.error} ${title}`,
    description
  });
}

/**
 * Crée un embed dédié aux logs de modération.
 */
function modLogEmbed(data) {
  const fields = [
    { name: '👤 Membre', value: `${data.target.tag} (\`${data.target.id}\`)`, inline: true },
    { name: '🛡️ Modérateur', value: `${data.moderator.tag} (\`${data.moderator.id}\`)`, inline: true },
    { name: '📝 Raison', value: data.reason ?? 'Aucune raison fournie' }
  ];

  if (data.duration) {
    fields.push({ name: '⏳ Durée', value: data.duration, inline: true });
  }
  if (data.channel) {
    fields.push({ name: '📍 Salon', value: `<#${data.channel}>` });
  }

  return baseEmbed({
    title: `${data.emoji ?? '🔧'} ${data.action}`,
    color: data.color ?? config.embedColor,
    fields
  });
}

module.exports = {
  baseEmbed,
  modLogEmbed,
  successEmbed,
  errorEmbed,
  EMOJIS,
  THEME,
  DIVIDER
};
