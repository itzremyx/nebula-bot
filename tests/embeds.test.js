// baseEmbed() : l'horodatage doit être l'instant présent, jamais l'epoch.
const test = require('node:test');
const assert = require('node:assert');

const { bootstrapConfig } = require('./helpers/bootstrap');
bootstrapConfig();

const { baseEmbed, modLogEmbed } = require('../src/utils/embeds');

const TEN_YEARS_MS = 10 * 365 * 24 * 60 * 60 * 1000;

test('sans timestamp, l\'embed porte l\'instant présent', () => {
  const before = Date.now();
  const embed = baseEmbed({ title: 'Test' });
  const after = Date.now();

  const stamp = Date.parse(embed.toJSON().timestamp);
  assert.ok(stamp >= before && stamp <= after, `horodatage hors de la fenêtre : ${embed.toJSON().timestamp}`);
});

test('un timestamp vrai ne produit pas le 1er janvier 1970', () => {
  // Régression : `timestamp: true` donnait l'epoch + 1 ms, affiché « 01/01/1970 01:00 ».
  const stamp = Date.parse(baseEmbed({ timestamp: true }).toJSON().timestamp);

  assert.ok(Date.now() - stamp < TEN_YEARS_MS, `horodatage suspect : ${new Date(stamp).toISOString()}`);
});

test('une date explicite est respectée', () => {
  const date = new Date('2026-05-01T12:00:00Z');

  assert.strictEqual(baseEmbed({ timestamp: date }).toJSON().timestamp, '2026-05-01T12:00:00.000Z');
  assert.strictEqual(baseEmbed({ timestamp: date.getTime() }).toJSON().timestamp, '2026-05-01T12:00:00.000Z');
});

test('timestamp à false retire l\'horodatage', () => {
  assert.strictEqual(baseEmbed({ timestamp: false }).toJSON().timestamp, undefined);
});

test('le footer préfixe sans doubler « Nebula »', () => {
  assert.strictEqual(baseEmbed({ footerText: 'Modération' }).toJSON().footer.text, 'Nebula • Modération');
  assert.strictEqual(baseEmbed().toJSON().footer.text, 'Nebula • Modération');
});

test('les logs de modération horodatent aussi à l\'instant présent', () => {
  const embed = modLogEmbed({
    action: 'Bannissement',
    target: { tag: 'cible#0001', id: '111' },
    moderator: { tag: 'staff#0002', id: '222' },
    reason: 'Test'
  });

  const stamp = Date.parse(embed.toJSON().timestamp);
  assert.ok(Math.abs(Date.now() - stamp) < 60_000, `horodatage suspect : ${new Date(stamp).toISOString()}`);
});
