// baseEmbed() : l'horodatage doit être l'instant présent, jamais l'epoch.
const test = require('node:test');
const assert = require('node:assert');

const { bootstrapConfig } = require('./helpers/bootstrap');
bootstrapConfig();

const { baseEmbed, modLogEmbed } = require('../src/utils/embeds');

const ONE_MINUTE = 60 * 1000;

/** Vérifie qu'un embed est horodaté à l'instant présent, à la minute près. */
function assertStampedNow(embed, label) {
  const stamp = Date.parse(embed.toJSON().timestamp);
  assert.ok(
    Math.abs(Date.now() - stamp) < ONE_MINUTE,
    `${label} : horodatage suspect ${new Date(stamp).toISOString()}`
  );
}

test('sans timestamp, l\'embed porte l\'instant présent', () => {
  const before = Date.now();
  const embed = baseEmbed({ title: 'Test' });
  const after = Date.now();

  const stamp = Date.parse(embed.toJSON().timestamp);
  assert.ok(stamp >= before && stamp <= after, `horodatage hors de la fenêtre : ${embed.toJSON().timestamp}`);
});

test('un timestamp vrai ne produit pas le 1er janvier 1970', () => {
  // Régression : `timestamp: true` donnait l'epoch + 1 ms, affiché « 01/01/1970 01:00 ».
  // Fenêtre symétrique : elle attrape aussi bien une date passée qu'une date future.
  const before = Date.now();
  const stamp = Date.parse(baseEmbed({ timestamp: true }).toJSON().timestamp);

  assert.ok(stamp >= before && stamp <= Date.now(), `horodatage suspect : ${new Date(stamp).toISOString()}`);
});

test('une date explicite est respectée', () => {
  const date = new Date('2026-05-01T12:00:00Z');

  assert.strictEqual(baseEmbed({ timestamp: date }).toJSON().timestamp, '2026-05-01T12:00:00.000Z');
  assert.strictEqual(baseEmbed({ timestamp: date.getTime() }).toJSON().timestamp, '2026-05-01T12:00:00.000Z');
});

test('une chaîne ISO est honorée, pas remplacée par l\'instant présent', () => {
  // Le code stocke des dates en `new Date().toISOString()` (par ex. `warns.timestamp`).
  assert.strictEqual(
    baseEmbed({ timestamp: '2026-05-01T12:00:00.000Z' }).toJSON().timestamp,
    '2026-05-01T12:00:00.000Z'
  );
});

test('une date invalide ne fait pas échouer la réponse', () => {
  // `new Date('nope')` passait la vérification `instanceof Date` puis levait
  // RangeError dans `toISOString()`, perdant tout l'embed et sa réponse.
  for (const value of [new Date('nope'), NaN, Infinity, 'pas une date', {}]) {
    const embed = baseEmbed({ timestamp: value });
    assertStampedNow(embed, `timestamp ${String(value)}`);
  }
});

test('timestamp à false retire l\'horodatage', () => {
  assert.strictEqual(baseEmbed({ timestamp: false }).toJSON().timestamp, undefined);
});

test('le footer préfixe sans doubler « Nebula »', () => {
  assert.strictEqual(baseEmbed({ footerText: 'Modération' }).toJSON().footer.text, 'Nebula • Modération');
  assert.strictEqual(baseEmbed().toJSON().footer.text, 'Nebula • Modération');

  // Le préfixe est déjà posé par baseEmbed : un appelant qui le répète ne doit
  // pas produire « Nebula • Nebula • … ».
  assert.strictEqual(baseEmbed({ footerText: 'Nebula • Aide' }).toJSON().footer.text, 'Nebula • Aide');
  assert.strictEqual(baseEmbed({ footerText: 'nebula •  Aide' }).toJSON().footer.text, 'Nebula • Aide');
  assert.ok(
    !baseEmbed({ footerText: 'Nebula • Aide' }).toJSON().footer.text.startsWith('Nebula • Nebula'),
    'le préfixe ne doit pas être doublé'
  );
});

test('les logs de modération horodatent aussi à l\'instant présent', () => {
  const embed = modLogEmbed({
    action: 'Bannissement',
    target: { tag: 'cible#0001', id: '111' },
    moderator: { tag: 'staff#0002', id: '222' },
    reason: 'Test'
  });

  assertStampedNow(embed, 'modLogEmbed');
});
