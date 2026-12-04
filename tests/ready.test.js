// Démarrage : le gestionnaire `ready` doit réellement pouvoir enregistrer les
// serveurs et purger les sessions. Il appelait `upsertGuild` et
// `pruneWebSessions` sans les importer : l'erreur était avalée par le `try`,
// le site perdait la liste des serveurs et le journal ne gardait qu'un WARN.
const test = require('node:test');
const assert = require('node:assert');
const { Collection, REST } = require('discord.js');

const { bootstrapConfig } = require('./helpers/bootstrap');
bootstrapConfig();

const ready = require('../src/events/ready');
const { getGuilds } = require('../src/utils/database');
const logger = require('../src/utils/logger');

// `ready` réenregistre les slash commands sur Discord : on coupe l'appel réseau
// pour que le test reste hermétique et hors ligne.
const originalPut = REST.prototype.put;
REST.prototype.put = async () => ({});
test.after(() => {
  REST.prototype.put = originalPut;
});

/** Faux client Discord : juste ce que `ready` parcourt au démarrage. */
function fakeClient() {
  const cache = new Collection();
  cache.set('g-ready', { id: 'g-ready', name: 'Serveur des tests' });

  return {
    guilds: { cache },
    user: { tag: 'Nebula#0001', id: '1', setActivity() {} },
    commands: new Collection()
  };
}

test('ready enregistre les serveurs sans erreur silencieuse', async () => {
  const warnings = [];
  const originalWarn = logger.warn;
  logger.warn = (message) => warnings.push(message);

  try {
    await ready.execute(fakeClient());
  } finally {
    logger.warn = originalWarn;
  }

  const stored = getGuilds().find((guild) => guild.guildId === 'g-ready');
  assert.ok(stored, 'le serveur doit être en base après le démarrage');
  assert.strictEqual(stored.name, 'Serveur des tests');

  assert.deepStrictEqual(
    warnings.filter((message) => /serveurs impossible|session/i.test(message)),
    [],
    'aucun échec ne doit être avalé au démarrage'
  );
});

test('ready purge les sessions web échues', async () => {
  const { createWebSession, pruneWebSessions } = require('../src/utils/database');

  // Une session déjà expirée : elle doit disparaître au démarrage.
  createWebSession('hash-expiree', 'u-1', new Date(Date.now() - 1000).toISOString());

  const warnings = [];
  const originalWarn = logger.warn;
  logger.warn = (message) => warnings.push(message);

  try {
    await ready.execute(fakeClient());
  } finally {
    logger.warn = originalWarn;
  }

  assert.deepStrictEqual(warnings, [], 'la purge ne doit pas échouer');
  assert.strictEqual(pruneWebSessions(), 0, 'plus aucune session échue ne doit rester');
});
