// API des modules : lecture de l'état, écriture protégée par jeton, validation.
// Chaque cas monte le vrai serveur HTTP sur un port éphémère.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { bootstrapConfig } = require('./helpers/bootstrap');

const LOG_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'nebula-modules-logs-'));
fs.writeFileSync(path.join(LOG_DIR, 'bot.log'), '', 'utf8');

const config = bootstrapConfig({
  logDir: LOG_DIR,
  dashboardEnabled: true,
  dashboardPort: 0,
  dashboardHost: '127.0.0.1',
  dashboardToken: 'jeton-de-test'
});

const database = require('../src/utils/database');
const { createHandler } = require('../src/web/server');
const { getModuleState } = require('../src/utils/modules');
const { getLevelSettings } = require('../src/utils/levelSettings');

const GUILD = 'g-modules';
const TOKEN = 'jeton-de-test';

async function withServer(run) {
  const server = http.createServer(createHandler());
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(server.address()).port}`;
  try {
    await run(base);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

function post(base, body, headers = {}) {
  return fetch(`${base}/api/modules?guild=${GUILD}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body)
  });
}

test.beforeEach(() => {
  database.upsertGuild(GUILD, 'Serveur Modules');
  database.db.prepare('DELETE FROM guild_settings WHERE guild_id = ?').run(GUILD);
  database.db.prepare('DELETE FROM guild_features WHERE guild_id = ?').run(GUILD);
});
test.after(() => {
  database.db.prepare('DELETE FROM guild_settings WHERE guild_id = ?').run(GUILD);
  database.db.prepare('DELETE FROM guild_features WHERE guild_id = ?').run(GUILD);
});

test('GET /api/modules expose les groupes et leurs valeurs par défaut', async () => {
  await withServer(async base => {
    const response = await fetch(`${base}/api/modules?guild=${GUILD}`);
    assert.strictEqual(response.status, 200);
    assert.match(response.headers.get('content-type'), /application\/json/);

    const payload = await response.json();
    assert.strictEqual(payload.guildId, GUILD);
    // Sans en-tête, la visite est anonyme : la page reste en lecture seule.
    assert.strictEqual(payload.canWrite, false);
    assert.strictEqual(payload.user, null);

    const ids = payload.groups.map(group => group.id);
    assert.deepEqual(ids, ['progression', 'vocal', 'suggestions', 'accueil']);

    const voice = payload.groups.find(group => group.id === 'vocal').fields[0];
    assert.strictEqual(voice.key, 'voice_min_members');
    assert.strictEqual(voice.value, 2);
    assert.strictEqual(voice.type, 'number');
  });
});

test('GET /api/modules : le jeton ouvre l’écriture', async () => {
  await withServer(async base => {
    const payload = await (await fetch(`${base}/api/modules?guild=${GUILD}`, {
      headers: { Authorization: `Bearer ${TOKEN}` }
    })).json();
    assert.strictEqual(payload.canWrite, true);
  });
});

test('GET /api/modules cible le serveur de la configuration par défaut', async () => {
  await withServer(async base => {
    database.upsertGuild(config.guildId, 'Serveur de config');
    const payload = await (await fetch(`${base}/api/modules`)).json();
    assert.strictEqual(payload.guildId, config.guildId);
  });
});

test('GET /api/modules ignore un serveur inconnu', async () => {
  await withServer(async base => {
    const payload = await (await fetch(`${base}/api/modules?guild=inconnu`)).json();
    assert.notStrictEqual(payload.guildId, 'inconnu');
  });
});

test('POST /api/modules sans jeton est refusé', async () => {
  await withServer(async base => {
    const response = await post(base, { voice_min_members: 4 });
    assert.strictEqual(response.status, 401);
    assert.strictEqual(getModuleState(GUILD).groups.find(g => g.id === 'vocal').fields[0].value, 2);
  });
});

test('POST /api/modules avec un mauvais jeton est refusé', async () => {
  await withServer(async base => {
    const response = await post(base, { voice_min_members: 4 }, { Authorization: 'Bearer presque-bon' });
    assert.strictEqual(response.status, 401);
  });
});

test('POST /api/modules enregistre un lot et le relit', async () => {
  await withServer(async base => {
    const response = await post(base, {
      voice_min_members: 4,
      suggestion_threshold: 5,
      welcome_channel_id: '123456789012345678'
    }, { Authorization: `Bearer ${TOKEN}` });

    assert.strictEqual(response.status, 200);
    const saved = await response.json();

    const voice = saved.groups.find(group => group.id === 'vocal').fields[0];
    assert.strictEqual(voice.value, 4);

    const state = getModuleState(GUILD);
    const suggestions = state.groups.find(group => group.id === 'suggestions').fields;
    assert.strictEqual(suggestions.find(field => field.key === 'suggestion_threshold').value, 5);
    assert.strictEqual(
      state.groups.find(group => group.id === 'accueil').fields.find(f => f.key === 'welcome_channel_id').value,
      '123456789012345678'
    );
  });
});

test('POST /api/modules écrit le cooldown XP dans les réglages de niveaux', async () => {
  await withServer(async base => {
    const response = await post(base, { leveling_cooldown_ms: 120000 }, { Authorization: `Bearer ${TOKEN}` });
    assert.strictEqual(response.status, 200);

    // Le registre délègue à levelSettings : les deux vues doivent concorder.
    assert.strictEqual(getLevelSettings(GUILD).cooldownMs, 120000);
  });
});

test('POST /api/modules rejette les valeurs invalides', async () => {
  await withServer(async base => {
    const sent = [
      { voice_min_members: 0 }, // sous le plancher
      { voice_min_members: 11 }, // au-dessus du plafond
      { voice_min_members: 2.5 }, // pas un entier
      { suggestion_threshold: -1 },
      { welcome_channel_id: 'pas-un-salon' },
      { reglage_inconnu: 1 },
      {},
      []
    ];

    for (const body of sent) {
      const response = await post(base, body, { Authorization: `Bearer ${TOKEN}` });
      assert.strictEqual(response.status, 400, JSON.stringify(body));
      assert.ok((await response.json()).error);
    }

    assert.strictEqual(getModuleState(GUILD).groups.find(g => g.id === 'vocal').fields[0].value, 2);
  });
});

test('POST /api/modules rejette un JSON illisible', async () => {
  await withServer(async base => {
    const response = await fetch(`${base}/api/modules?guild=${GUILD}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN}` },
      body: '{'
    });
    assert.strictEqual(response.status, 400);
  });
});

test('POST /api/modules accepte une remise au défaut du salon', async () => {
  await withServer(async base => {
    await post(base, { mod_logs_channel_id: '123456789012345678' }, { Authorization: `Bearer ${TOKEN}` });
    const response = await post(base, { mod_logs_channel_id: '' }, { Authorization: `Bearer ${TOKEN}` });
    assert.strictEqual(response.status, 200);

    const fields = (await response.json()).groups.find(group => group.id === 'accueil').fields;
    assert.strictEqual(fields.find(field => field.key === 'mod_logs_channel_id').value, '');
  });
});

test('la méthode DELETE est refusée', async () => {
  await withServer(async base => {
    const response = await fetch(`${base}/api/modules?guild=${GUILD}`, { method: 'DELETE' });
    assert.strictEqual(response.status, 405);
  });
});
