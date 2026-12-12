const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { bootstrapConfig } = require('./helpers/bootstrap');

const LOG_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'nebula-auth-logs-'));
fs.writeFileSync(path.join(LOG_DIR, 'bot.log'), '', 'utf8');

const config = bootstrapConfig({
  logDir: LOG_DIR,
  dashboardEnabled: true,
  dashboardPort: 0,
  dashboardHost: '127.0.0.1',
  dashboardToken: 'jeton-de-test',
  sessionSecret: 'secret-de-session-de-test',
  linkCodeTtlMinutes: 10
});

const db = require('../src/utils/database');
const { createHandler, clientIp, resetLoginAttempts, LOGIN_MAX_FAILURES, LOGIN_MAX_IP_FAILURES } = require('../src/web/server');
const auth = require('../src/web/auth');

const GUILD = 'g-auth';
const OTHER_GUILD = 'g-auth-bis';
const USER = 'u-auth-1';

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
  const raw = response.headers.get('set-cookie');
  assert.ok(raw, 'la réponse doit poser un cookie');
  return raw.split(';')[0];
}

async function registered(base, password = 'mot-de-passe-solide') {
  const { code } = auth.issueLinkCode(USER);
  const response = await post(base, '/api/register', {
    username: 'explorateur',
    password,
    code
  });
  assert.strictEqual(response.status, 200, await response.text().catch(() => ''));
  return cookieOf(response);
}

function wipe() {
  for (const table of ['web_users', 'web_sessions', 'web_link_codes', 'consents']) {
    db.db.prepare(`DELETE FROM ${table}`).run();
  }
  db.db.prepare('DELETE FROM guilds').run();
}

test.beforeEach(() => {

  resetLoginAttempts();
  wipe();
  db.upsertGuild(GUILD, 'Serveur Auth');
  db.upsertGuild(OTHER_GUILD, 'Autre Serveur');
});
test.after(() => wipe());

test('les routes de compte exigent un secret de signature', () => {

  assert.strictEqual(auth.accountsAvailable(), true);
});

test('/api/register refuse un code inconnu', async () => {
  await withServer(async base => {
    const response = await post(base, '/api/register', {
      username: 'explorateur',
      password: 'mot-de-passe-solide',
      code: 'ZZZZZZZZ'
    });

    assert.strictEqual(response.status, 401);
    assert.strictEqual((await response.json()).error, 'code_invalid');
    assert.strictEqual(db.getWebUser('explorateur'), null);
  });
});

test('/api/register exige un mot de passe d\'au moins 10 caractères', async () => {
  await withServer(async base => {
    const { code } = auth.issueLinkCode(USER);
    const response = await post(base, '/api/register', { username: 'explorateur', password: 'court', code });

    assert.strictEqual(response.status, 400);
    assert.strictEqual((await response.json()).error, 'password_short');
  });
});

test('/api/register refuse un pseudo invalide', async () => {
  await withServer(async base => {
    const { code } = auth.issueLinkCode(USER);
    for (const username of ['a', 'pseudo avec espaces', '<script>', 'x'.repeat(33)]) {
      const response = await post(base, '/api/register', { username, password: 'mot-de-passe-solide', code });
      assert.strictEqual(response.status, 400, username);
    }
  });
});

test('/api/register ouvre une session et consomme le code', async () => {
  await withServer(async base => {
    const { code } = auth.issueLinkCode(USER);
    const response = await post(base, '/api/register', {
      username: 'explorateur',
      password: 'mot-de-passe-solide',
      code
    });

    assert.strictEqual(response.status, 200);
    assert.strictEqual(response.headers.get('cache-control'), 'no-store');

    const cookie = response.headers.get('set-cookie');
    assert.match(cookie, /nebula_session=/);
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Lax/);

    assert.match(cookie, /Max-Age=15552000/);

    assert.strictEqual(db.getLinkCode(code), null);

    const stored = db.getWebUser('explorateur');
    assert.ok(!stored.passwordHash.includes('mot-de-passe-solide'));
    assert.strictEqual(stored.userId, USER);
  });
});

test('/api/session sans cookie ne révèle pas de compte', async () => {
  await withServer(async base => {
    const payload = await (await fetch(`${base}/api/session`)).json();
    assert.strictEqual(payload.authenticated, false);
    assert.strictEqual(payload.consent, null);
    assert.ok(Array.isArray(payload.guilds));
  });
});

test('/api/session reconnaît le cookie posé à l\'inscription', async () => {
  await withServer(async base => {
    const cookie = await registered(base);
    const response = await fetch(`${base}/api/session?guild=${GUILD}`, { headers: { Cookie: cookie } });

    assert.strictEqual(response.headers.get('cache-control'), 'no-store');
    const payload = await response.json();
    assert.strictEqual(payload.authenticated, true);
    assert.strictEqual(payload.user.username, 'explorateur');
    assert.strictEqual(payload.guildId, GUILD);
    assert.strictEqual(payload.consent.guildId, GUILD);
    assert.strictEqual(payload.consent.complete, false);
  });
});

test('un cookie forgé est rejeté sans toucher à la base', async () => {
  await withServer(async base => {
    await registered(base);

    const forged = 'nebula_session=jeton-invente.signature-inventee';
    const payload = await (await fetch(`${base}/api/session`, { headers: { Cookie: forged } })).json();
    assert.strictEqual(payload.authenticated, false);
  });
});

test('/api/register refuse un second compte pour le même membre Discord', async () => {
  await withServer(async base => {
    await registered(base);

    const { code } = auth.issueLinkCode(USER);
    const response = await post(base, '/api/register', { username: 'bis', password: 'mot-de-passe-solide', code });

    assert.strictEqual(response.status, 409);
    assert.strictEqual((await response.json()).error, 'account_exists');
  });
});

test('/api/register refuse un pseudo déjà pris', async () => {
  await withServer(async base => {
    await registered(base);

    const { code } = auth.issueLinkCode('u-auth-2');
    const response = await post(base, '/api/register', { username: 'explorateur', password: 'mot-de-passe-solide', code });

    assert.strictEqual(response.status, 400);
    assert.strictEqual((await response.json()).error, 'username_taken');
  });
});

test('/api/login accepte le bon mot de passe et refuse le mauvais', async () => {
  await withServer(async base => {
    await registered(base);

    const wrong = await post(base, '/api/login', { username: 'explorateur', password: 'pas-le-bon' });
    assert.strictEqual(wrong.status, 401);
    assert.strictEqual((await wrong.json()).error, 'credentials');

    const unknown = await post(base, '/api/login', { username: 'inconnu', password: 'pas-le-bon' });
    assert.strictEqual(unknown.status, 401);
    assert.strictEqual((await unknown.json()).error, 'credentials');

    const good = await post(base, '/api/login', { username: 'EXPLORATEUR', password: 'mot-de-passe-solide' });
    assert.strictEqual(good.status, 200);
    assert.match(good.headers.get('set-cookie'), /nebula_session=/);

    const payload = await (await fetch(`${base}/api/session`, { headers: { Cookie: cookieOf(good) } })).json();
    assert.strictEqual(payload.authenticated, true);
  });
});

test('/api/login bloque au-delà de la limite d\'échecs', async () => {
  await withServer(async base => {
    await registered(base);

    for (let i = 0; i < LOGIN_MAX_FAILURES; i++) {
      const attempt = await post(base, '/api/login', { username: 'explorateur', password: 'pas-le-bon' });
      assert.strictEqual(attempt.status, 401, `échec ${i + 1}`);
    }

    const blocked = await post(base, '/api/login', { username: 'explorateur', password: 'pas-le-bon' });
    assert.strictEqual(blocked.status, 429);
    assert.strictEqual((await blocked.json()).error, 'too_many_attempts');

    assert.ok(Number(blocked.headers.get('retry-after')) > 0);
    assert.strictEqual(blocked.headers.get('cache-control'), 'no-store');

    const good = await post(base, '/api/login', { username: 'EXPLORATEUR', password: 'mot-de-passe-solide' });
    assert.strictEqual(good.status, 429);
  });
});

test('une connexion réussie remet le compteur à zéro', async () => {
  await withServer(async base => {
    await registered(base);

    for (let i = 0; i < LOGIN_MAX_FAILURES - 1; i++) {
      await post(base, '/api/login', { username: 'explorateur', password: 'pas-le-bon' });
    }
    assert.strictEqual((await post(base, '/api/login', {
      username: 'explorateur',
      password: 'mot-de-passe-solide'
    })).status, 200);

    for (let i = 0; i < LOGIN_MAX_FAILURES; i++) {
      const attempt = await post(base, '/api/login', { username: 'explorateur', password: 'pas-le-bon' });
      assert.strictEqual(attempt.status, 401, `échec ${i + 1} après reconnexion`);
    }
  });
});

test('le budget par IP est plus large que celui par pseudo', async () => {
  await withServer(async base => {
    await registered(base);

    for (let i = 0; i < LOGIN_MAX_FAILURES; i++) {
      await post(base, '/api/login', { username: `inconnu-${i}`, password: 'pas-le-bon' });
    }
    assert.strictEqual((await post(base, '/api/login', {
      username: 'explorateur',
      password: 'mot-de-passe-solide'
    })).status, 200);

    resetLoginAttempts();
    for (let i = 0; i < LOGIN_MAX_IP_FAILURES; i++) {
      await post(base, '/api/login', { username: `série-${i}`, password: 'pas-le-bon' });
    }
    assert.strictEqual((await post(base, '/api/login', {
      username: 'explorateur',
      password: 'mot-de-passe-solide'
    })).status, 429);

    resetLoginAttempts();
    assert.strictEqual((await post(base, '/api/login', {
      username: 'explorateur',
      password: 'mot-de-passe-solide'
    })).status, 200);
  });
});

test('/api/logout efface le cookie et la session', async () => {
  await withServer(async base => {
    const cookie = await registered(base);

    const response = await post(base, '/api/logout', {}, cookie);
    assert.strictEqual(response.status, 200);
    assert.match(response.headers.get('set-cookie'), /Max-Age=0/);

    const payload = await (await fetch(`${base}/api/session`, { headers: { Cookie: cookie } })).json();
    assert.strictEqual(payload.authenticated, false);

    assert.strictEqual((await post(base, '/api/login', {
      username: 'explorateur',
      password: 'mot-de-passe-solide'
    })).status, 200);
  });
});

test('une session expirée est supprimée et non reconnue', async () => {
  await withServer(async base => {
    const cookie = await registered(base);
    const token = decodeURIComponent(cookie.split('=')[1]);
    const hash = auth.hashToken(token.split('.')[0]);

    db.db.prepare(`UPDATE web_sessions SET expires_at = ? WHERE token_hash = ?`)
      .run(new Date(Date.now() - 1000).toISOString(), hash);

    const payload = await (await fetch(`${base}/api/session`, { headers: { Cookie: cookie } })).json();
    assert.strictEqual(payload.authenticated, false);
    assert.strictEqual(db.getWebSession(hash), null);
  });
});

test('pruneWebSessions supprime les sessions échues', async () => {
  const { token } = auth.openSession(USER);
  const hash = auth.hashToken(token);
  db.db.prepare(`UPDATE web_sessions SET expires_at = ? WHERE token_hash = ?`)
    .run(new Date(Date.now() - 1000).toISOString(), hash);

  assert.ok(db.pruneWebSessions() >= 1);
  assert.strictEqual(db.getWebSession(hash), null);
});

test('routes de compte sans secret : 503 plutôt qu\'une session invérifiable', async () => {

  const { sessionSecret, dashboardToken } = config;
  config.sessionSecret = '';
  config.dashboardToken = '';

  try {
    assert.strictEqual(auth.accountsAvailable(), false);
    await withServer(async base => {
      const response = await post(base, '/api/login', { username: 'explorateur', password: 'mot-de-passe-solide' });
      assert.strictEqual(response.status, 503);
      assert.match((await response.json()).error, /Comptes désactivés/);
    });
  } finally {
    config.sessionSecret = sessionSecret;
    config.dashboardToken = dashboardToken;
  }
});

test('le code de liaison expire et n\'est plus utilisable', async () => {
  await withServer(async base => {
    const { code } = auth.issueLinkCode(USER);
    db.db.prepare(`UPDATE web_link_codes SET expires_at = ? WHERE code = ?`)
      .run(new Date(Date.now() - 1000).toISOString(), code);

    const response = await post(base, '/api/register', { username: 'explorateur', password: 'mot-de-passe-solide', code });
    assert.strictEqual(response.status, 401);
  });
});

test('/api/register est limité par adresse IP', async () => {
  const { REGISTER_MAX_PER_IP } = require('../src/web/server');

  await withServer(async base => {

    for (let i = 0; i < REGISTER_MAX_PER_IP; i++) {
      const response = await post(base, '/api/register', {
        username: `inconnu-${i}`,
        password: 'mot-de-passe-solide',
        code: 'CODE-BIDON'
      });
      assert.strictEqual(response.status, 401, `tentative ${i}`);
    }

    const blocked = await post(base, '/api/register', {
      username: 'explorateur',
      password: 'mot-de-passe-solide',
      code: auth.issueLinkCode(USER).code
    });
    assert.strictEqual(blocked.status, 429);
    assert.ok(Number(blocked.headers.get('retry-after')) > 0);

    assert.strictEqual((await post(base, '/api/login', {
      username: 'explorateur',
      password: 'mot-de-passe-solide'
    })).status, 401);

    resetLoginAttempts();
    assert.strictEqual((await post(base, '/api/register', {
      username: 'explorateur',
      password: 'mot-de-passe-solide',
      code: auth.issueLinkCode(USER).code
    })).status, 200);
  });
});

test('/api/register n\'entame pas le budget des connexions', async () => {
  await withServer(async base => {
    await registered(base);

    for (let i = 0; i < 3; i++) {
      await post(base, '/api/register', {
        username: `inconnu-${i}`,
        password: 'mot-de-passe-solide',
        code: 'CODE-BIDON'
      });
    }

    assert.strictEqual((await post(base, '/api/login', {
      username: 'explorateur',
      password: 'mot-de-passe-solide'
    })).status, 200);
  });
});

test('le cookie de session est `Secure` quand la requête arrive en HTTPS', async () => {
  await withServer(async base => {
    const { code } = auth.issueLinkCode(USER);

    const response = await fetch(`${base}/api/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-Proto': 'https' },
      body: JSON.stringify({ username: 'explorateur', password: 'mot-de-passe-solide', code })
    });

    assert.strictEqual(response.status, 200);
    assert.match(response.headers.get('set-cookie'), /; Secure/);

    const plain = await post(base, '/api/login', {
      username: 'explorateur',
      password: 'mot-de-passe-solide'
    });
    assert.ok(!/; Secure/.test(plain.headers.get('set-cookie')), plain.headers.get('set-cookie'));
  });
});

test('clientIp ignore les en-têtes quand trustProxy est faux', () => {

  config.trustProxy = false;
  const req = {
    socket: { remoteAddress: '10.0.0.1' },
    headers: { 'x-forwarded-for': '203.0.113.7', 'cf-connecting-ip': '203.0.113.9' }
  };
  assert.strictEqual(clientIp(req), '10.0.0.1');
});

test('clientIp préfère CF-Connecting-IP derrière un proxy', () => {
  config.trustProxy = true;
  try {
    const req = {
      socket: { remoteAddress: '10.0.0.1' },
      headers: { 'x-forwarded-for': '203.0.113.7, 10.0.0.1', 'cf-connecting-ip': '203.0.113.9' }
    };
    assert.strictEqual(clientIp(req), '203.0.113.9');
  } finally {
    config.trustProxy = false;
  }
});

test('clientIp retient le dernier saut de X-Forwarded-For', () => {

  config.trustProxy = true;
  try {
    const req = {
      socket: { remoteAddress: '10.0.0.1' },
      headers: { 'x-forwarded-for': '1.2.3.4, 198.51.100.23, 10.0.0.1' }
    };
    assert.strictEqual(clientIp(req), '10.0.0.1');
  } finally {
    config.trustProxy = false;
  }
});

test('clientIp retombe sur le socket sans en-tête', () => {
  config.trustProxy = true;
  try {
    const req = { socket: { remoteAddress: '10.0.0.1' }, headers: {} };
    assert.strictEqual(clientIp(req), '10.0.0.1');
    assert.strictEqual(clientIp({ headers: {} }), 'inconnue');
  } finally {
    config.trustProxy = false;
  }
});

test('derrière un proxy, une IP bloquée n\'entame pas le budget des autres', async () => {
  const { REGISTER_MAX_PER_IP } = require('../src/web/server');
  config.trustProxy = true;

  try {
    await withServer(async base => {
      const postFrom = (ip, body) => fetch(`${base}/api/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
        body: JSON.stringify(body)
      });

      for (let i = 0; i < REGISTER_MAX_PER_IP; i++) {
        const response = await postFrom('198.51.100.66', {
          username: `inconnu-${i}`,
          password: 'mot-de-passe-solide',
          code: 'CODE-BIDON'
        });
        assert.strictEqual(response.status, 401, `tentative ${i}`);
      }

      assert.strictEqual((await postFrom('198.51.100.66', {
        username: 'explorateur',
        password: 'mot-de-passe-solide',
        code: auth.issueLinkCode(USER).code
      })).status, 429);

      assert.strictEqual((await postFrom('203.0.113.5', {
        username: 'explorateur',
        password: 'mot-de-passe-solide',
        code: auth.issueLinkCode(USER).code
      })).status, 200);
    });
  } finally {
    config.trustProxy = false;
    resetLoginAttempts();
  }
});
