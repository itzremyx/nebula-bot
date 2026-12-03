// Amorçage commun des tests : charge `src/config.js` avec des valeurs de test
// (la configuration ne contient plus de garde `process.exit`).
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');

const ROOT = path.join(__dirname, '..', '..');
const CONFIG_PATH = path.join(ROOT, 'src', 'config.js');

/**
 * Base SQLite jetable propre au process de test : `node --test` lance un
 * process par fichier, en parallèle. Ils partageraient sinon
 * `data/nebula.sqlite` et SQLite répondrait « database is locked ».
 */
function testDatabasePath() {
  const dir = path.join(os.tmpdir(), 'nebula-tests');
  fs.mkdirSync(dir, { recursive: true });
  sweepStale(dir);

  const file = path.join(dir, `nebula-${process.pid}.sqlite`);

  process.on('exit', () => {
    for (const suffix of ['', '-journal', '-wal', '-shm']) {
      try { fs.rmSync(`${file}${suffix}`, { force: true }); } catch { /* handle encore ouvert */ }
    }
  });

  return file;
}

/**
 * Supprime les bases laissées par des process de test terminés. SQLite garde
 * son fichier ouvert jusqu'à la sortie du process : la suppression depuis un
 * handler `exit` échoue sous Windows, d'où ce balayage au démarrage suivant.
 */
function sweepStale(dir) {
  for (const name of fs.readdirSync(dir)) {
    const match = /^nebula-(\d+)\.sqlite/.exec(name);
    if (!match) continue;

    const pid = Number(match[1]);
    if (pid === process.pid) continue;

    try {
      process.kill(pid, 0);
      continue; // process encore vivant : on ne touche pas à sa base
    } catch { /* process terminé */ }

    try { fs.rmSync(path.join(dir, name), { force: true }); } catch { /* ignore */ }
  }
}

function bootstrapConfig(overrides = {}) {
  const source = fs.readFileSync(CONFIG_PATH, 'utf8');

  // `src/config.js` fusionne `src/config.local.js` quand il existe : on le
  // neutralise pour que les tests ne dépendent pas de la machine (un token
  // réel y ferait échouer ou fuiter dans les journaux).
  process.env.NEBULA_TEST_CONFIG = '1';

  const mod = new Module(CONFIG_PATH, null);
  mod.filename = CONFIG_PATH;
  mod.id = CONFIG_PATH;
  mod.loaded = true;
  mod._compile(source, CONFIG_PATH);

  mod.exports.token = 'test-token';
  mod.exports.clientId = '1';
  mod.exports.guildId = '9';
  mod.exports.dbPath = process.env.NEBULA_TEST_DB || testDatabasePath();
  Object.assign(mod.exports, overrides);

  require.cache[CONFIG_PATH] = mod;
  return mod.exports;
}

module.exports = { bootstrapConfig, testDatabasePath, ROOT, CONFIG_PATH };
