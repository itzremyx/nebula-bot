// Utilitaires Minecraft : UUID hors-ligne, formatage, mode du serveur.
const test = require('node:test');
const assert = require('node:assert');

const { bootstrapConfig } = require('./helpers/bootstrap');
const config = bootstrapConfig();

const {
  offlineUuid,
  formatUuid,
  resolvedMode,
  isCracked,
  skinUrl
} = require('../src/utils/minecraft');

// Valeur de référence connue : MD5('OfflinePlayer:Notch') avec les bits de
// version 3 et de variante RFC 4122 forcés. C'est l'UUID qu'attribue un
// serveur cracké, et celui qu'on retrouve sur les sites de skins hors-ligne.
const NOTCH_OFFLINE_UUID = 'b50ad385-829d-3141-a216-7e7d7539ba7f';

test('offlineUuid reproduit l\'UUID hors-ligne de référence', () => {
  assert.strictEqual(offlineUuid('Notch'), NOTCH_OFFLINE_UUID);
});

test('offlineUuid suit la casse du pseudo, comme un serveur Minecraft', () => {
  // MD5('OfflinePlayer:Notch') et MD5('OfflinePlayer:notch') diffèrent :
  // normaliser ici produirait un UUID que le serveur ne reconnaîtrait pas.
  assert.notStrictEqual(offlineUuid('notch'), offlineUuid('Notch'));
});

test('offlineUuid positionne la version 3 et la variante RFC 4122', () => {
  // Le 13e caractère (index 14, après le premier tiret) code la version,
  // le 17e (index 19) la variante.
  const uuid = offlineUuid('Steve');
  assert.match(uuid, /^[0-9a-f]{8}-[0-9a-f]{4}-3[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test('formatUuid insère les tirets d\'un UUID Mojang', () => {
  assert.strictEqual(
    formatUuid('069a79f444e94726a5befca90e38aaf5'),
    '069a79f4-44e9-4726-a5be-fca90e38aaf5'
  );
});

test('formatUuid laisse passer une valeur absente ou déjà formatée', () => {
  assert.strictEqual(formatUuid(null), null);
  assert.strictEqual(formatUuid(NOTCH_OFFLINE_UUID), NOTCH_OFFLINE_UUID);
});

test('resolvedMode retombe sur cracked pour une valeur inconnue', () => {
  const original = config.minecraftMode;

  try {
    for (const value of ['premuim', '', null, 'FREE']) {
      config.minecraftMode = value;
      assert.strictEqual(resolvedMode(), 'cracked', `valeur fautive : ${value}`);
      assert.strictEqual(isCracked(), true);
    }

    config.minecraftMode = ' Premium ';
    assert.strictEqual(resolvedMode(), 'premium', 'espaces et casse doivent être tolérés');
    assert.strictEqual(isCracked(), false);
  } finally {
    config.minecraftMode = original;
  }
});

test('le mode par défaut du projet est cracked', () => {
  assert.strictEqual(config.minecraftMode, 'cracked');
});

test('skinUrl est nulle sans identité prouvée', () => {
  // En cracké, l'UUID hors-ligne ne correspond à aucun skin : Crafatar
  // renverrait une image cassée.
  assert.strictEqual(skinUrl(NOTCH_OFFLINE_UUID, false), null);
  assert.strictEqual(skinUrl(null, true), null);
  assert.match(skinUrl(NOTCH_OFFLINE_UUID, true), /avatars\/b50ad385-829d-3141-a216-7e7d7539ba7f/);
});
