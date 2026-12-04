/**
 * Boutons de vote des suggestions.
 *
 * Les votes sont ouverts à tous les membres ; Accepter / Refuser reste réservé
 * au staff et vit dans le menu de `src/commands/general/suggest.js`.
 */
const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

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

module.exports = { voteRow };
