// Consentements aux documents légaux : serveur par serveur, versionnés.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { bootstrapConfig } = require('./helpers/bootstrap');

const LOG_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'nebula-consents-logs-'));
fs.writeFileSync(path.join(LOG_DIR, 'bot.log'), '', 'utf8');

bootstrapConfig({
  logDir: LOG_DIR,
  dashboardEnabled: true,
  dashboardPort: 0,
  dashboardHost: '127.0.0.1',
  dashboardToken: 'jeton-de-test',
  sessionSecret: 'secret-de-test'
});

const db = require('../src/utils/database');
const auth = require('../src/web/auth');
const consents = require('../src/utils/consents');
const { createHandler } = require('../src/web/server');

const GUILD = 'g-consents';
const OTHER = 'g-consents-bis';
const USER = 'u-consents';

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

function post(base, route, body, cookie) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  return fetch(`${base}${route}`, { method: 'POST', headers, body: JSON.stringify(body) });
}

function cookieOf(response) {
  return response.headers.get('set-cookie').split(';')[0];
}

async function signedIn(base) {
  const { code } = auth.issueLinkCode(USER);
  const response = await post(base, '/api/register', {
    username: 'consentant',
    password: 'mot-de-passe-solide',
    code
  });
  assert.strictEqual(response.status, 200);
  return cookieOf(response);
}

function wipe() {
  for (const table of ['web_users', 'web_sessions', 'web_link_codes', 'consents']) {
    db.db.prepare(`DELETE FROM ${table}`).run();
  }
  db.db.prepare('DELETE FROM guilds').run();
}

test.beforeEach(() => {
  wipe();
  db.upsertGuild(GUILD, 'Serveur Consentements');
  db.upsertGuild(OTHER, 'Autre Serveur');
});
test.after(() => wipe());

test('les documents connus sont les conditions et la politique', () => {
  assert.deepEqual(consents.DOCUMENT_KEYS, ['terms', 'privacy']);
  assert.strictEqual(consents.isDocument('terms'), true);
  assert.strictEqual(consents.isDocument('cgv'), false);
  assert.strictEqual(consents.isDocument('toString'), false);
});

test('l\'état initial est vide et incomplet', () => {
  const state = consents.consentState(USER, GUILD);

  assert.strictEqual(state.guildId, GUILD);
  assert.strictEqual(state.complete, false);
  assert.deepEqual(state.documents.map(document => document.key), ['terms', 'privacy']);
  assert.ok(state.documents.every(document => document.accepted === false));
});

test('accepter un document ne complète pas l\'autre', () => {
  const state = consents.acceptDocument(USER, GUILD, 'terms');

  assert.strictEqual(state.complete, false);
  const terms = state.documents.find(document => document.key === 'terms');
  assert.strictEqual(terms.accepted, true);
  assert.ok(terms.acceptedAt);
  assert.strictEqual(state.documents.find(document => document.key === 'privacy').accepted, false);
});

test('les deux accords complètent l\'état', () => {
  consents.acceptDocument(USER, GUILD, 'terms');
  const state = consents.acceptDocument(USER, GUILD, 'privacy');

  assert.strictEqual(state.complete, true);
  assert.ok(state.documents.every(document => document.accepted));
});

test('les accords sont cloisonnés par serveur', () => {
  consents.acceptDocument(USER, GUILD, 'terms');
  consents.acceptDocument(USER, GUILD, 'privacy');

  const other = consents.consentState(USER, OTHER);
  assert.strictEqual(other.complete, false);
  assert.ok(other.documents.every(document => document.accepted === false));

  // Le premier serveur reste complet.
  assert.strictEqual(consents.consentState(USER, GUILD).complete, true);
});

test('une version périmée ne vaut plus accord', () => {
  consents.acceptDocument(USER, GUILD, 'terms');

  // Le texte change : la version enregistrée n'est plus la version courante.
  db.db.prepare(`UPDATE consents SET version = '0.9' WHERE user_id = ? AND guild_id = ? AND document = ?`)
    .run(USER, GUILD, 'terms');

  const state = consents.consentState(USER, GUILD);
  const terms = state.documents.find(document => document.key === 'terms');
  assert.strictEqual(terms.accepted, false);
  assert.strictEqual(terms.acceptedAt, null);
  assert.strictEqual(state.complete, false);
});

test('accepter deux fois met à jour sans dupliquer', () => {
  consents.acceptDocument(USER, GUILD, 'terms');
  consents.acceptDocument(USER, GUILD, 'terms');

  const rows = db.getConsents(USER).filter(row => row.guildId === GUILD && row.document === 'terms');
  assert.strictEqual(rows.length, 1);
});

test('un document ou un serveur inconnu est refusé', () => {
  assert.strictEqual(consents.acceptDocument(USER, GUILD, 'cgv'), null);
  assert.strictEqual(consents.acceptDocument(USER, 'g-inconnu', 'terms'), null);
  assert.strictEqual(consents.consentState(USER, null).complete, false);
});

test('POST /api/consent exige une session', async () => {
  await withServer(async base => {
    const response = await post(base, '/api/consent', { guildId: GUILD, document: 'terms' });
    assert.strictEqual(response.status, 401);
    assert.strictEqual((await response.json()).error, 'auth');
  });
});

test('POST /api/consent enregistre l\'accord du compte connecté', async () => {
  await withServer(async base => {
    const cookie = await signedIn(base);

    const response = await post(base, '/api/consent', { guildId: GUILD, document: 'terms' }, cookie);
    assert.strictEqual(response.status, 200);
    assert.strictEqual(response.headers.get('cache-control'), 'no-store');

    const { consent } = await response.json();
    assert.strictEqual(consent.guildId, GUILD);
    assert.strictEqual(consent.complete, false);
    assert.strictEqual(consent.documents.find(document => document.key === 'terms').accepted, true);

    // Relu par la session : l'accord a bien été persisté pour ce serveur.
    const session = await (await fetch(`${base}/api/session?guild=${GUILD}`, { headers: { Cookie: cookie } })).json();
    assert.strictEqual(session.consent.documents.find(document => document.key === 'terms').accepted, true);
  });
});

test('POST /api/consent refuse un document ou un serveur inconnu', async () => {
  await withServer(async base => {
    const cookie = await signedIn(base);

    const badDocument = await post(base, '/api/consent', { guildId: GUILD, document: 'cgv' }, cookie);
    assert.strictEqual(badDocument.status, 400);

    const badGuild = await post(base, '/api/consent', { guildId: 'g-inconnu', document: 'terms' }, cookie);
    assert.strictEqual(badGuild.status, 400);
  });
});

test('POST /api/consent refuse un JSON illisible', async () => {
  await withServer(async base => {
    const cookie = await signedIn(base);
    const response = await fetch(`${base}/api/consent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: 'pas du json'
    });
    assert.strictEqual(response.status, 400);
  });
});
