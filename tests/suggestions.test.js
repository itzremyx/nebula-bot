// Votes des membres sur les suggestions : enregistrement, bascule, retrait,
// et rendu des boutons.
const test = require('node:test');
const assert = require('node:assert');

const { bootstrapConfig } = require('./helpers/bootstrap');
bootstrapConfig();

const { setSuggestionVote, getSuggestionVotes } = require('../src/utils/database');
const { voteRow } = require('../src/utils/suggestions');

test('un vote est comptabilisé', () => {
  const votes = setSuggestionVote('msg-a', 'u-1', 'up');
  assert.deepStrictEqual(votes, { up: 1, down: 0, mine: 'up' });
});

test('un second membre ajoute son vote', () => {
  setSuggestionVote('msg-b', 'u-1', 'up');
  setSuggestionVote('msg-b', 'u-2', 'up');
  setSuggestionVote('msg-b', 'u-3', 'down');
  assert.deepStrictEqual(getSuggestionVotes('msg-b', 'u-2'), { up: 2, down: 1, mine: 'up' });
});

test('recliquer sur le même bouton retire le vote', () => {
  setSuggestionVote('msg-c', 'u-1', 'up');
  const votes = setSuggestionVote('msg-c', 'u-1', 'up');
  assert.deepStrictEqual(votes, { up: 0, down: 0, mine: null });
});

test('voter à l\'opposé remplace le vote précédent', () => {
  setSuggestionVote('msg-d', 'u-4', 'up');
  const votes = setSuggestionVote('msg-d', 'u-4', 'down');
  assert.deepStrictEqual(votes, { up: 0, down: 1, mine: 'down' });
});

test('un vote invalide est refusé', () => {
  assert.throws(() => setSuggestionVote('msg-e', 'u-5', 'sideways'), /Vote inconnu/);
});

test('les votes de plusieurs suggestions ne se mélangent pas', () => {
  setSuggestionVote('msg-f', 'u-1', 'up');
  setSuggestionVote('msg-g', 'u-2', 'down');
  assert.deepStrictEqual(getSuggestionVotes('msg-f', 'u-1'), { up: 1, down: 0, mine: 'up' });
  assert.deepStrictEqual(getSuggestionVotes('msg-g', 'u-1'), { up: 0, down: 1, mine: null });
});

test('la rangée de vote porte les customId et les décomptes', () => {
  const row = voteRow('123456789', { up: 7, down: 2, mine: 'up' });
  const [up, down] = row.components;

  assert.strictEqual(up.data.custom_id, 'suggest_vote_up_123456789');
  assert.strictEqual(down.data.custom_id, 'suggest_vote_down_123456789');
  assert.strictEqual(up.data.label, 'Pour · 7');
  assert.strictEqual(down.data.label, 'Contre · 2');
  assert.strictEqual(up.data.style, 1, 'le vote exprimé est mis en évidence');
  assert.strictEqual(down.data.style, 2);
});

test('la rangée de vote fonctionne sans décompte', () => {
  const row = voteRow('42');
  assert.strictEqual(row.components[0].data.label, 'Pour · 0');
  assert.strictEqual(row.components[1].data.label, 'Contre · 0');
});

test('une suggestion tranchée fige ses boutons de vote', () => {
  const row = voteRow('99', { up: 4, down: 1 }, { disabled: true });
  assert.strictEqual(row.components[0].data.disabled, true);
  assert.strictEqual(row.components[1].data.disabled, true);
  assert.strictEqual(row.components[0].data.label, 'Pour · 4', 'le décompte reste lisible');
});
