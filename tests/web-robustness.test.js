// Robustesse du serveur HTTP et de la sauvegarde : ce qui casse quand une
// dépendance échoue, et ce qui doit rester debout malgré ça.
//
// Le cas central : une exception dans une route ne doit pas remonter au
// processus. `src/utils/process.js` arrête le bot sur `uncaughtException`,
// donc une base verrouillée pendant une requête couperait aussi Discord.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { bootstrapConfig } = require('./helpers/bootstrap');

const LOG_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'nebula-robust-logs-'));
fs.writeFileSync(path.join(LOG_DIR, 'bot.log'), '', 'utf8');

// Les sauvegardes de test ne doivent pas atterrir dans `data/backups/` du
// dépôt : `scripts/backup.js` résout ses chemins au chargement.
const BACKUP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'nebula-robust-backups-'));

const config = bootstrapConfig({
  logDir: LOG_DIR,
  backupDir: BACKUP_DIR,
  dashboardEnabled: true,
  dashboardPort: 0,
  dashboardHost: '127.0.0.1',
  dashboardToken: 'jeton-de-test'
});

const database = require('../src/utils/database');
const { createHandler, healthPayload } = require('../src/web/server');

async function startServer(client = null) {
  const server = http.createServer(createHandler(client));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    base: `http://127.0.0.1:${port}`,
    close: () => new Promise(resolve => server.close(resolve))
  };
}

async function withServer(run, client = null) {
  const server = await startServer(client);
  try {
    await run(server);
  } finally {
    await server.close();
  }
}

/** Lit le journal de test (fichier propre à ce process). */
function readLog() {
  try {
    return fs.readFileSync(path.join(LOG_DIR, 'bot.log'), 'utf8');
  } catch {
    return '';
  }
}

test('une exception dans une route répond 500 sans tuer le serveur', async () => {
  database.upsertGuild(config.guildId, 'Serveur de test');

  // On casse la lecture des réglages en base : `/api/levels` lève, et c'est
  // exactement le genre de panne (base verrouillée) qui doit rester locale.
  // La substitution porte sur la propriété du module, lue à chaque appel.
  const original = database.getGuildSetting;
  database.getGuildSetting = () => {
    throw new Error('base verrouillée (test)');
  };
  const before = readLog().length;

  try {
    await withServer(async ({ base }) => {
      const response = await fetch(`${base}/api/levels`);
      assert.equal(response.status, 500);
      assert.deepEqual(await response.json(), { error: 'Erreur interne.' });
      assert.equal(response.headers.get('cache-control'), 'no-store');
    });
  } finally {
    database.getGuildSetting = original;
  }

  const logged = readLog().slice(before);
  assert.match(logged, /\[site\] GET \/api\/levels/);
  assert.match(logged, /base verrouillée \(test\)/);

  // Et le serveur répond toujours après l'incident.
  await withServer(async ({ base }) => {
    const health = await fetch(`${base}/healthz`);
    assert.equal(health.status, 200);
  });
});

test('/healthz annonce la base, la disponibilité Discord et l\'uptime', async () => {
  await withServer(async ({ base }) => {
    const response = await fetch(`${base}/healthz`);
    assert.equal(response.status, 200);

    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.equal(payload.database, true);
    assert.ok(Number.isInteger(payload.uptime) && payload.uptime >= 0);
    assert.equal(typeof payload.ready, 'boolean');
    assert.equal(typeof payload.bot, 'boolean');
    assert.ok('sha' in payload);
  });
});

test('/healthz distingue un client connecté d\'un simple jeton configuré', () => {
  const ready = { isReady: () => true };
  const offline = { isReady: () => false };

  assert.equal(healthPayload(ready).ready, true);
  assert.equal(healthPayload(ready).bot, true);
  assert.equal(healthPayload(offline).ready, false);
  assert.equal(healthPayload(null).ready, false);
  // Un jeton suffit à `bot` : « pas encore connecté » et « pas configuré »
  // ne sont pas la même panne.
  assert.equal(healthPayload(null).bot, true);
});

test('une base injoignable fait passer /healthz en 503', async () => {
  const original = database.db.prepare;

  try {
    await withServer(async ({ base }) => {
      database.db.prepare = () => {
        throw new Error('base fermée (test)');
      };
      const response = await fetch(`${base}/healthz`);
      assert.equal(response.status, 503);

      const payload = await response.json();
      assert.equal(payload.ok, false);
      assert.equal(payload.database, false);
      // Le détail reste lisible : la sonde sait quoi regarder.
      assert.ok('sha' in payload);
    });
  } finally {
    database.db.prepare = original;
  }
});

test('la sauvegarde vérifie la copie avant de faire tourner les anciennes', () => {
  const { backup, verify, backupDir } = require('../scripts/backup.js');

  const result = backup();
  assert.ok(fs.existsSync(result.target), 'le fichier produit doit exister');
  assert.ok(result.bytes > 0);
  assert.doesNotThrow(() => verify(result.target));

  // Une copie tronquée doit être rejetée, pas acceptée sur sa seule taille.
  const broken = path.join(backupDir, 'nebula-1999-01-01-000000.sqlite');
  fs.writeFileSync(broken, 'SQLite format 3 garbage', 'utf8');
  try {
    assert.throws(() => verify(broken), /copie incohérente|file is not a database|no such table/i);
  } finally {
    fs.rmSync(broken, { force: true });
  }
});
