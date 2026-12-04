// Accès au tableau de bord par identifiant Discord : propriétaires (accès
// total), accès nominatifs en lecture seule ou en écriture, et refus des
// comptes qui n'ont rien reçu. Le serveur HTTP réel est monté à chaque cas.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { bootstrapConfig } = require('./helpers/bootstrap');

const LOG_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'nebula-access-logs-'));
fs.writeFileSync(path.join(LOG_DIR, 'bot.log'), '', 'utf8');

const OWNER = '111111111111111111';
const READER = '222222222222222222';
const WRITER = '333333333333333333';
const NOBODY = '444444444444444444';
const STAFF = '555555555555555555';

const config = bootstrapConfig({
  logDir: LOG_DIR,
  dashboardEnabled: true,
  dashboardPort: 0,
  dashboardHost: '127.0.0.1',
  dashboardToken: 'jeton-de-test',
  sessionSecret: 'secret-de-session-de-test',
  webOwnerIds: [OWNER],
  levelingCooldownMs: 60000,
  levelRoles: []
});

const db = require('../src/utils/database');
const auth = require('../src/web/auth');
const access = require('../src/web/access');
const { createHandler } = require('../src/web/server');
const { getLevelSettings } = require('../src/utils/levelSettings');

const GUILD = config.guildId;

async function withServer(run, client = null) {
  const server = http.createServer(createHandler(client));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(server.address()).port}`;
  try {
    await run(base);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

/** Compte de site pour cet identifiant Discord, et son cookie de session. */
async function cookieFor(userId, username = `u${userId.slice(-4)}`) {
  const { hash, salt } = await auth.hashPassword('mot-de-passe-de-test');
  database_createUser(userId, username, hash, salt);
  const result = await auth.login({ username, password: 'mot-de-passe-de-test' });
  assert.equal(result.ok, true);
  return result.cookie.split(';')[0];
}

function database_createUser(userId, username, hash, salt) {
  try {
    db.createWebUser({ userId, username, passwordHash: hash, passwordSalt: salt });
  } catch {
    // Le compte existe déjà (créé par un cas précédent) : on le réutilise.
  }
}

function postJson(base, route, body, cookie) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.cookie = cookie;
  return fetch(`${base}${route}`, { method: 'POST', headers, body: JSON.stringify(body) });
}

function getSession(base, cookie) {
  return fetch(`${base}/api/session`, { headers: cookie ? { cookie } : {} }).then(r => r.json());
}

/** Faux client Discord : un serveur connu et un membre staff optionnel. */
function fakeDiscord(member = null) {
  return {
    guilds: {
      cache: {
        get(id) {
          if (id !== GUILD) return undefined;
          return {
            id,
            ownerId: '999999999999999999',
            members: {
              async fetch(userId) {
                if (!member || member.id !== userId) {
                  const error = new Error('Unknown Member');
                  error.code = 10007;
                  throw error;
                }
                return member;
              }
            }
          };
        }
      }
    }
  };
}

function staffMember(id) {
  return {
    id,
    permissions: { has: name => name === 'ManageChannels' },
    roles: { cache: { has: () => false } }
  };
}

test('un propriétaire déclaré dans la config a l’écriture et le drapeau owner', async () => {
  await withServer(async base => {
    const cookie = await cookieFor(OWNER);

    const session = await getSession(base, cookie);
    assert.equal(session.access, 'write');
    assert.equal(session.canWrite, true);
    assert.equal(session.owner, true);
  });
});

test('un compte sans accès n’a ni lecture ni écriture', async () => {
  await withServer(async base => {
    const cookie = await cookieFor(NOBODY);

    const session = await getSession(base, cookie);
    assert.equal(session.access, 'none');
    assert.equal(session.canWrite, false);
    assert.equal(session.owner, false);

    const state = await (await fetch(`${base}/api/levels`, { headers: { cookie } })).json();
    assert.equal(state.access, 'none');
    assert.equal(state.canWrite, false);

    const response = await postJson(base, '/api/levels', { cooldownMs: 180000, roles: [] }, cookie);
    assert.equal(response.status, 401);
  });
});

test('un accès lecture seule consulte mais ne peut pas enregistrer', async () => {
  db.setWebAccess(GUILD, READER, 'read', OWNER);

  await withServer(async base => {
    const cookie = await cookieFor(READER);

    const session = await getSession(base, cookie);
    assert.equal(session.access, 'read');
    assert.equal(session.canWrite, false);

    const state = await (await fetch(`${base}/api/levels`, { headers: { cookie } })).json();
    assert.equal(state.access, 'read');
    assert.equal(state.cooldownMs, 60000);

    const response = await postJson(base, '/api/levels', { cooldownMs: 180000, roles: [] }, cookie);
    assert.equal(response.status, 401);
  });
});

test('un accès écriture enregistre les réglages sans être staff du serveur', async () => {
  db.setWebAccess(GUILD, WRITER, 'write', OWNER);

  // Client Discord qui ne connaît aucun membre : l'accès vient de la base.
  await withServer(async base => {
    const cookie = await cookieFor(WRITER);

    const session = await getSession(base, cookie);
    assert.equal(session.access, 'write');
    assert.equal(session.canWrite, true);
    assert.equal(session.owner, false);

    const response = await postJson(base, '/api/levels', {
      cooldownMs: 150000,
      roles: [{ level: 3, roleId: '333333333333333333' }]
    }, cookie);

    assert.equal(response.status, 200);
    assert.equal(getLevelSettings(GUILD).cooldownMs, 150000);

    db.setGuildSetting(GUILD, 'leveling_cooldown_ms', '60000');
  }, fakeDiscord());
});

test('un membre staff Discord garde l’écriture sans ligne en base', async () => {
  await withServer(async base => {
    const cookie = await cookieFor(STAFF);

    const session = await getSession(base, cookie);
    assert.equal(session.access, 'write');
    assert.equal(session.canWrite, true);
    // Staff du serveur, pas propriétaire du site : pas de gestion des accès.
    assert.equal(session.owner, false);
  }, fakeDiscord(staffMember(STAFF)));
});

test('le jeton de tableau de bord donne l’écriture sans compte', async () => {
  await withServer(async base => {
    const response = await fetch(`${base}/api/levels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer jeton-de-test' },
      body: JSON.stringify({ cooldownMs: 175000, roles: [] })
    });

    assert.equal(response.status, 200);
    assert.equal(getLevelSettings(GUILD).cooldownMs, 175000);
    db.setGuildSetting(GUILD, 'leveling_cooldown_ms', '60000');
  });
});

test('seul un propriétaire peut lister et modifier les accès', async () => {
  await withServer(async base => {
    const nobody = await cookieFor(NOBODY);

    const refused = await fetch(`${base}/api/access`, { headers: { cookie: nobody } });
    assert.equal(refused.status, 403);

    const refusedWrite = await postJson(base, '/api/access', { userId: READER, level: 'write' }, nobody);
    assert.equal(refusedWrite.status, 403);

    // Le jeton non plus : accorder un accès permanent demande un vrai compte.
    const refusedToken = await fetch(`${base}/api/access`, {
      headers: { Authorization: 'Bearer jeton-de-test' }
    });
    assert.equal(refusedToken.status, 401);
  });
});

test('un propriétaire accorde, remplace et retire un accès', async () => {
  await withServer(async base => {
    const owner = await cookieFor(OWNER);
    const target = '666666666666666666';

    const granted = await postJson(base, '/api/access', { userId: target, level: 'read' }, owner);
    assert.equal(granted.status, 200);
    assert.equal(db.getWebAccess(GUILD, target).level, 'read');

    const upgraded = await postJson(base, '/api/access', { userId: target, level: 'write' }, owner);
    const upgradedBody = await upgraded.json();
    assert.equal(upgradedBody.entry.level, 'write');
    assert.equal(upgradedBody.entry.grantedBy, OWNER);

    const listed = await (await fetch(`${base}/api/access`, { headers: { cookie: owner } })).json();
    assert.ok(listed.entries.some(e => e.userId === target && e.level === 'write'));

    const removed = await postJson(base, '/api/access', { userId: target, level: null }, owner);
    assert.equal(removed.status, 200);
    assert.equal(db.getWebAccess(GUILD, target), null);
  });
});

test('la liste des accès inclut les propriétaires, marqués comme tels', async () => {
  await withServer(async base => {
    const owner = await cookieFor(OWNER);
    const listed = await (await fetch(`${base}/api/access`, { headers: { cookie: owner } })).json();

    const entry = listed.entries.find(e => e.userId === OWNER);
    assert.ok(entry, 'le propriétaire doit apparaître');
    assert.equal(entry.owner, true);
    assert.equal(entry.level, 'write');
  });
});

test('un identifiant invalide ou un propriétaire est refusé', async () => {
  await withServer(async base => {
    const owner = await cookieFor(OWNER);

    for (const userId of ['', 'abc', '123', 'rôle-staff']) {
      const response = await postJson(base, '/api/access', { userId, level: 'read' }, owner);
      assert.equal(response.status, 400, `« ${userId} » doit être refusé`);
    }

    const onOwner = await postJson(base, '/api/access', { userId: OWNER, level: 'read' }, owner);
    assert.equal(onOwner.status, 400);
    assert.equal((await onOwner.json()).error, 'owner');
  });
});

test('un niveau inconnu est refusé', async () => {
  await withServer(async base => {
    const owner = await cookieFor(OWNER);
    const response = await postJson(base, '/api/access', {
      userId: '777777777777777777',
      level: 'admin'
    }, owner);

    assert.equal(response.status, 400);
    assert.equal((await response.json()).error, 'invalid_level');
  });
});

test('resolveLevel : propriétaire, staff, base, puis aucun accès', () => {
  db.setWebAccess(GUILD, '888888888888888888', 'read', OWNER);

  assert.equal(access.resolveLevel(OWNER, GUILD), 'write');
  assert.equal(access.resolveLevel('999999999999999999', GUILD, { staff: true }), 'write');
  assert.equal(access.resolveLevel('888888888888888888', GUILD), 'read');
  assert.equal(access.resolveLevel('123456789012345678', GUILD), 'none');
  assert.equal(access.resolveLevel(null, GUILD), 'none');

  // Un accès sur un serveur ne vaut pas sur un autre.
  assert.equal(access.resolveLevel('888888888888888888', 'g-autre'), 'none');
});

test('isValidUserId n’accepte que des flocons numériques', () => {
  assert.equal(access.isValidUserId('111111111111111111'), true);
  assert.equal(access.isValidUserId(' 111111111111111111 '), true);
  assert.equal(access.isValidUserId('111111111111'), false);
  assert.equal(access.isValidUserId('1111111111111111111111'), false);
  assert.equal(access.isValidUserId('11111a111111111111'), false);
  assert.equal(access.isValidUserId(''), false);
  assert.equal(access.isValidUserId(null), false);
});
