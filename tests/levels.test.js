// Progression XP : courbe, plafond, barre de progression.
const test = require('node:test');
const assert = require('node:assert');

const { MAX_LEVEL, xpForLevel, levelFromXp, progressFor, formatXP } = require('../src/utils/levels');

test('le niveau 1 correspond à 0 XP', () => {
  assert.strictEqual(levelFromXp(0), 1);
  assert.strictEqual(levelFromXp(24), 1);
});

test('la courbe est cohérente avec xpForLevel', () => {
  for (const level of [1, 2, 3, 5, 10, 50]) {
    assert.strictEqual(levelFromXp(xpForLevel(level)), level, `niveau ${level}`);
    if (level > 1) {
      assert.strictEqual(levelFromXp(xpForLevel(level) - 1), level - 1, `juste avant ${level}`);
    }
  }
});

test('le niveau est plafonné à MAX_LEVEL', () => {
  assert.strictEqual(levelFromXp(10 ** 12), MAX_LEVEL);
  assert.strictEqual(levelFromXp(Number.MAX_SAFE_INTEGER), MAX_LEVEL);
});

test('le plafond est effectivement atteignable', () => {
  assert.ok(MAX_LEVEL >= 50 && MAX_LEVEL <= 200, `MAX_LEVEL = ${MAX_LEVEL}`);
});

test('la progression reste entre 0 et 100', () => {
  for (const xp of [0, 1, 25, 49, 50, 199, 200, 5000, 10 ** 9]) {
    const progress = progressFor(xp, levelFromXp(xp));
    assert.ok(progress >= 0 && progress <= 100, `xp=${xp} → ${progress}`);
  }
  assert.strictEqual(progressFor(0, 1), 0);
  // Courbe 25*(n-1)^2 : le niveau 2 s'ouvre à 25 XP, donc 12 XP = 48 %.
  assert.strictEqual(progressFor(12, 1), 48);
  assert.strictEqual(progressFor(0, MAX_LEVEL), 100);
});

test('un XP négatif ne casse pas la formule', () => {
  assert.strictEqual(levelFromXp(-100), 1);
});

test('formatXP sépare les milliers', () => {
  assert.strictEqual(formatXP(0), '0');
  assert.strictEqual(formatXP(999), '999');
  assert.strictEqual(formatXP(1000), '1 000');
  assert.strictEqual(formatXP(12500), '12 500');
  assert.strictEqual(formatXP(1234567), '1 234 567');
  // Le séparateur est une espace simple : pas d'insécable dans les embeds.
  assert.strictEqual(formatXP(1000), '1' + ' ' + '000');
});

test('formatXP tolère les entrées sales', () => {
  assert.strictEqual(formatXP(-42), '0');
  assert.strictEqual(formatXP(null), '0');
  assert.strictEqual(formatXP(undefined), '0');
  assert.strictEqual(formatXP('abc'), '0');
  assert.strictEqual(formatXP(1250.9), '1 250');
});
