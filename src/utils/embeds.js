const { EmbedBuilder } = require('discord.js');
const config = require('../../config');

const EMOJIS = {
  success: '✅',
  error: '❌',
  warn: '⚠️',
  info: 'ℹ️',
  star: '⭐',
  galaxy: '🌌',
  planet: '🪐',
  meteor: '☄️'
};

/**
 * Crée un embed avec le thème galaxie (couleur, footer, horodatage).
 */
function baseEmbed(data = {}) {
  const embed = new EmbedBuilder({
    color: data.color ?? config.embedColor,
    timestamp: true,
    footer: {
      text: `Nebula • ${data.footerText ?? 'Modération stellaire'}`
    }
  });

  if (data.title) embed.setTitle(data.title);
  if (data.description) embed.setDescription(data.description);
  if (data.fields) embed.addFields(data.fields);
  if (data.thumbnail) embed.setThumbnail(data.thumbnail);
  if (data.iconURL) embed.setFooter({ text: embed.data.footer.text, iconURL: data.iconURL });

  return embed;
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

module.exports = { baseEmbed, modLogEmbed, EMOJIS };
