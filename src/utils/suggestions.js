const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const config = require('../config');
const db = require('./database');
const { baseEmbed, THEME } = require('./embeds');
const { getModuleValue } = require('./modules');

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

async function announceThreshold(channel, messageId, votes) {
  const suggestion = db.getSuggestion(messageId);
  if (!suggestion) return false;

  const threshold = getModuleValue(suggestion.guildId, 'suggestion_threshold');
  if (!Number.isInteger(threshold) || threshold <= 0) return false;

  const score = (votes.up ?? 0) - (votes.down ?? 0);
  if (score < threshold) return false;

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
