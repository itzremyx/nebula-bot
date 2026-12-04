/**
 * Boutons de vote des suggestions et seuil de décision.
 *
 * Les votes sont ouverts à tous les membres ; Accepter / Refuser reste réservé
 * au staff et vit dans le menu de `src/commands/general/suggest.js`.
 */
const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const config = require('../config');
const db = require('./database');
const { baseEmbed, THEME } = require('./embeds');
const { getModuleValue } = require('./modules');

/**
 * Rangée des boutons « Pour » / « Contre » d'une suggestion.
 * Le décompte est incrusté dans les labels : un clic réédite le message.
 * Le bouton du vote exprimé par le lecteur est mis en évidence.
 * `{ disabled: true }` fige la rangée une fois la suggestion tranchée.
 */
function voteRow(messageId, votes = { up: 0, down: 0, mine: null }, { disabled = false } = {}) {
  const up = votes.up ?? 0;
  const down = votes.down ?? 0;

  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`suggest_vote_up_${messageId}`)
      .setLabel(`Pour · ${up}`)
      .setStyle(votes.mine === 'up' ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setDisabled(disabled),
    new ButtonBuilder()
      .setCustomId(`suggest_vote_down_${messageId}`)
      .setLabel(`Contre · ${down}`)
      .setStyle(votes.mine === 'down' ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setDisabled(disabled)
  );
}

/**
 * Prévenir le staff quand une suggestion atteint son seuil de décision.
 *
 * Le seuil se compte en score (pour moins contre) et vaut `0` par défaut :
 * aucune alerte tant qu'il n'est pas réglé. L'alerte n'est envoyée qu'une
 * fois par suggestion : la base retient qu'elle a eu lieu, même si les votes
 * continuent de bouger.
 *
 * @returns {Promise<boolean>} true si une alerte vient d'être envoyée.
 */
async function announceThreshold(channel, messageId, votes) {
  const suggestion = db.getSuggestion(messageId);
  if (!suggestion) return false;

  const threshold = getModuleValue(suggestion.guildId, 'suggestion_threshold');
  if (!Number.isInteger(threshold) || threshold <= 0) return false;

  const score = (votes.up ?? 0) - (votes.down ?? 0);
  if (score < threshold) return false;

  // `markSuggestionAlerted` ne réussit qu'une fois : deux clics simultanés ne
  // peuvent pas produire deux pings.
  if (!db.markSuggestionAlerted(messageId)) return false;

  const roles = (config.staffRoleIds ?? []).map(roleId => `<@&${roleId}>`).join(' ');
  const embed = baseEmbed({
    color: THEME.accent,
    title: `Suggestion à trancher`,
    description: [
      `La suggestion a atteint son seuil de \`${threshold}\` voix.`,
      '',
      `Pour \`${votes.up ?? 0}\` · Contre \`${votes.down ?? 0}\` · Score \`${score}\``,
      '',
      `[Ouvrir la suggestion](https://discord.com/channels/${suggestion.guildId}/${suggestion.channelId}/${messageId})`
    ].join('\n')
  });

  await channel.send({ content: roles || undefined, embeds: [embed] });
  return true;
}

module.exports = { voteRow, announceThreshold };
