// Événement de montée de niveau : le message d'annonce doit réellement partir.
// Régression : le titre utilisait une variable `level` inexistante, l'erreur
// était avalée par un `catch {}` vide et aucune annonce n'était envoyée.
const test = require('node:test');
const assert = require('node:assert');

const { bootstrapConfig } = require('./helpers/bootstrap');
bootstrapConfig();

const { setGuildFeature, addXP } = require('../src/utils/database');
const { xpForLevel } = require('../src/utils/levels');
const leveling = require('../src/events/leveling');

const GUILD = 'g-leveling';
// Un utilisateur par test : la base est partagée par tout le fichier.
const USER_A = 'u-leveling-a';
const USER_B = 'u-leveling-b';
const USER_C = 'u-leveling-c';

/** Faux message Discord suffisant pour déclencher une montée de niveau. */
function fakeMessage(userId, onSend) {
  return {
    author: { id: userId, bot: false, toString: () => `<@${userId}>` },
    guild: { id: GUILD },
    member: {
      guild: {
        roles: { cache: new Map() },
        members: { me: { roles: { highest: { position: 99 } } } }
      },
      roles: { cache: new Map(), add: async () => undefined }
    },
    channel: { send: onSend }
  };
}

test('une montée de niveau envoie bien le message d\'annonce', async () => {
  setGuildFeature(GUILD, 'xp_enabled', 'true');
  addXP(USER_A, GUILD, xpForLevel(2) - 1); // à 1 XP du palier du niveau 2
  leveling.levelingCooldowns.clear();

  const envoye = [];
  await leveling.execute(fakeMessage(USER_A, async (payload) => {
    const data = payload.embeds[0].data ?? payload.embeds[0];
    envoye.push(data);
  }));

  assert.strictEqual(envoye.length, 1, 'le message de montée de niveau doit être envoyé');
  assert.strictEqual(envoye[0].title, 'Niveau 2 atteint');
  assert.match(envoye[0].description, /passe au niveau `2`/);
});

test('sans montée de niveau, aucun message n\'est envoyé', async () => {
  setGuildFeature(GUILD, 'xp_enabled', 'true');
  leveling.levelingCooldowns.clear();

  const envoye = [];
  await leveling.execute(fakeMessage(USER_A, async (payload) => envoye.push(payload)));

  assert.strictEqual(envoye.length, 0);
});

test('un salon inaccessible n\'interrompt pas l\'événement', async () => {
  setGuildFeature(GUILD, 'xp_enabled', 'true');
  addXP(USER_B, GUILD, xpForLevel(3) - 1); // franchit le palier du niveau 3
  leveling.levelingCooldowns.clear();

  const erreurs = process.listeners('uncaughtException');
  const messages = [];
  const capture = (msg) => messages.push(String(msg));

  // `console.error` est appelé, l'événement ne doit pas lever.
  const originalError = console.error;
  console.error = capture;
  try {
    await leveling.execute(fakeMessage(USER_B, async () => {
      throw new Error('Missing Access');
    }));
  } finally {
    console.error = originalError;
  }

  assert.deepStrictEqual(process.listeners('uncaughtException'), erreurs);
  assert.ok(
    messages.some((m) => m.includes('Message de montée de niveau non envoyé')),
    'l\'erreur d\'envoi doit être tracée, pas avalée'
  );
});

test('la feature XP désactivée bloque tout gain', async () => {
  setGuildFeature(GUILD, 'xp_enabled', 'false');
  leveling.levelingCooldowns.clear();

  const envoye = [];
  await leveling.execute(fakeMessage(USER_C, async (payload) => envoye.push(payload)));

  assert.strictEqual(envoye.length, 0);
});
