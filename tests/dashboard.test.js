// Serveur HTTP du bot : pages statiques, journaux et réglages XP.
// Chaque cas monte le serveur sur un port éphémère et passe par fetch, pour
// vérifier le comportement réel plutôt que le handler isolé.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { bootstrapConfig } = require('./helpers/bootstrap');

// Journal de test propre à ce process : on ne veut ni lire ni polluer logs/bot.log.
const LOG_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'nebula-logs-'));
fs.writeFileSync(
  path.join(LOG_DIR, 'bot.log'),
  [
    '[2026-12-01T10:00:00.000Z] [INFO] Bot connecté',
    '[2026-12-01T10:00:05.000Z] [WARN] Salon introuvable',
    '[2026-12-01T10:00:09.000Z] [ERROR] Échec de la commande /ban',
    '    at handler (src/commands/mod/ban.js:12:3)',
    ''
  ].join('\n'),
  'utf8'
);

const config = bootstrapConfig({
  logDir: LOG_DIR,
  dashboardEnabled: true,
  dashboardPort: 0,
  dashboardHost: '127.0.0.1',
  dashboardToken: 'jeton-de-test',
  levelingCooldownMs: 60000,
  levelRoles: [{ level: 5, roleId: '111111111111111111' }]
});

const database = require('../src/utils/database');
const auth = require('../src/web/auth');
const { createHandler, envPort } = require('../src/web/server');
const { getLevelSettings } = require('../src/utils/levelSettings');

const GUILD = config.guildId;

/** Démarre le serveur sur un port libre et renvoie sa base d'URL. */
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

test('pages du site servies depuis site/', async () => {
  await withServer(async ({ base }) => {
    const home = await fetch(`${base}/`);
    assert.equal(home.status, 200);
    assert.match(home.headers.get('content-type'), /text\/html/);
    assert.match(await home.text(), /<html/i);

    // Alias sans extension, comme les liens du menu. Le repli est en anglais,
    // `i18n.js` ne s'exécute pas dans un simple fetch.
    const terms = await fetch(`${base}/terms`);
    assert.equal(terms.status, 200);
    assert.match(await terms.text(), /Terms of service/i);

    const css = await fetch(`${base}/style.css`);
    assert.equal(css.status, 200);
    assert.match(css.headers.get('content-type'), /text\/css/);
  });
});

test('les feuilles de style et les scripts sont versionnés dans les pages', async () => {
  await withServer(async ({ base }) => {
    const home = await fetch(`${base}/`);
    const html = await home.text();

    // Le proxy devant le bot impose son propre cache aux fichiers statiques :
    // la page doit demander une URL qui change avec le fichier, sinon une page
    // fraîche arrive avec une ancienne feuille ou d'anciennes traductions.
    for (const name of ['fonts.css', 'style.css', 'i18n.js', 'lang/en.js', 'lang/fr.js']) {
      const pattern = new RegExp(`(?:href|src)="${name.replace('.', '\\.')}\\?v=([a-f0-9]{8})"`);
      const match = html.match(pattern);
      assert.ok(match, `${name} devrait être versionné dans la page`);

      const asset = await fetch(`${base}/${name}?v=${match[1]}`);
      assert.equal(asset.status, 200, name);
    }

    // La version vient du fichier, pas de la page : deux pages la partagent.
    const levels = await (await fetch(`${base}/levels`)).text();
    assert.equal(
      html.match(/style\.css\?v=([a-f0-9]{8})/)[1],
      levels.match(/style\.css\?v=([a-f0-9]{8})/)[1]
    );
  });
});

test('fichiers hors périmètre refusés', async () => {
  await withServer(async ({ base }) => {
    // `..` est neutralisé par path.resolve : ni config ni base ne doivent sortir.
    for (const target of [
      '/src/config.js',
      '/../src/config.js',
      '/..%2F..%2Fpackage.json',
      '/data/nebula.sqlite',
      '/route-inconnue'
    ]) {
      const response = await fetch(base + target);
      assert.equal(response.status, 404, `${target} devrait renvoyer 404`);
    }
  });
});

test('GET /api/logs renvoie le journal parsé', async () => {
  await withServer(async ({ base }) => {
    const response = await fetch(`${base}/api/logs`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /application\/json/);

    const payload = await response.json();
    assert.equal(payload.totalLines, 3);
    assert.equal(payload.counts.INFO, 1);
    assert.equal(payload.counts.ERROR, 1);

    // La trace de pile reste rattachée à l'entrée ERROR.
    const error = payload.entries.find(entry => entry.level === 'ERROR');
    assert.match(error.message, /ban\.js:12:3/);
  });
});

test('GET /api/logs?limit= borne le nombre d\'entrées', async () => {
  await withServer(async ({ base }) => {
    const payload = await (await fetch(`${base}/api/logs?limit=1`)).json();
    assert.equal(payload.totalLines, 1);
    assert.equal(payload.entries[0].level, 'ERROR');
  });
});

test('GET /logs-data.js sert le script attendu par logs.html', async () => {
  await withServer(async ({ base }) => {
    const response = await fetch(`${base}/logs-data.js`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /javascript/);

    const text = await response.text();
    assert.match(text, /^window\.NEBULA_LOGS = /m);
    assert.match(text, /Bot connecté/);
  });
});

test('GET /api/levels expose les réglages effectifs', async () => {
  await withServer(async ({ base }) => {
    const payload = await (await fetch(`${base}/api/levels`)).json();
    assert.equal(payload.cooldownMs, 60000);
    assert.deepEqual(payload.roles, [{ level: 5, roleId: '111111111111111111' }]);
    assert.equal(payload.guildId, GUILD);
  });
});

test('GET /api/levels : lecture seule sans jeton ni session', async () => {
  await withServer(async ({ base }) => {
    // Le jeton configuré n'est pas dans la page : une visite anonyme ne peut
    // pas écrire, et la page doit le savoir pour désactiver son bouton.
    const anonymous = await (await fetch(`${base}/api/levels`)).json();
    assert.equal(anonymous.canWrite, false);
    assert.equal(anonymous.user, null);

    // Un script qui présente le jeton, lui, peut écrire.
    const scripted = await (await fetch(`${base}/api/levels`, {
      headers: { Authorization: 'Bearer jeton-de-test' }
    })).json();
    assert.equal(scripted.canWrite, true);
  });
});

test('POST /api/levels sans jeton est refusé', async () => {
  await withServer(async ({ base }) => {
    const response = await fetch(`${base}/api/levels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cooldownMs: 120000, roles: [] })
    });

    assert.equal(response.status, 401);
    assert.equal(getLevelSettings(GUILD).cooldownMs, 60000);
  });
});

test('POST /api/levels avec un mauvais jeton est refusé', async () => {
  await withServer(async ({ base }) => {
    const response = await fetch(`${base}/api/levels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer presque-bon' },
      body: JSON.stringify({ cooldownMs: 120000, roles: [] })
    });

    assert.equal(response.status, 401);
  });
});

test('POST /api/levels rejette les valeurs invalides', async () => {
  await withServer(async ({ base }) => {
    const sent = [
      { cooldownMs: 1, roles: [] }, // sous le plancher
      { cooldownMs: 60000, roles: [{ level: 1, roleId: '111111111111111111' }] }, // niveau 1
      { cooldownMs: 60000, roles: [{ level: 5, roleId: 'pas-un-id' }] }, // rôle invalide
      { cooldownMs: 60000, roles: [{ level: 5, roleId: '123456789012345678' }, { level: 9, roleId: '123456789012345678' }] }, // doublon
      { cooldownMs: 60000 } // roles absent
    ];

    for (const body of sent) {
      const response = await fetch(`${base}/api/levels`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer jeton-de-test' },
        body: JSON.stringify(body)
      });

      assert.equal(response.status, 400, JSON.stringify(body));
      assert.ok((await response.json()).error);
    }

    assert.equal(getLevelSettings(GUILD).cooldownMs, 60000);
  });
});

test('POST /api/levels enregistre et persiste', async () => {
  await withServer(async ({ base }) => {
    const body = {
      cooldownMs: 120000,
      roles: [
        { level: 20, roleId: '222222222222222222' },
        { level: 5, roleId: '111111111111111111' }
      ]
    };

    const response = await fetch(`${base}/api/levels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer jeton-de-test' },
      body: JSON.stringify(body)
    });

    assert.equal(response.status, 200);
    const saved = await response.json();
    // Trié par niveau, comme le fait le bot à l'attribution.
    assert.deepEqual(saved.roles.map(tier => tier.level), [5, 20]);

    // Écrit en base : un nouveau démarrage relit la même chose.
    const stored = getLevelSettings(GUILD);
    assert.equal(stored.cooldownMs, 120000);
    assert.equal(stored.roles.length, 2);

    // Et `config` suit, puisque leveling.js lit ce fichier directement.
    assert.equal(config.levelingCooldownMs, 120000);

    database.setGuildSetting(GUILD, 'leveling_cooldown_ms', '60000');
  });
});

/**
 * Faux client Discord : un serveur connu, avec un seul membre dont on choisit
 * les permissions. C'est exactement ce que `server.js` interroge pour décider
 * si un compte connecté peut écrire.
 */
function fakeDiscord({ guildId = GUILD, member = null, ownerId = '999' } = {}) {
  return {
    guilds: {
      cache: {
        get(id) {
          if (id !== guildId) return undefined;
          return {
            id,
            ownerId,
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

/** Membre avec les permissions demandées (`has` prend des chaînes ici). */
function memberWith(needed, id = '424242424242424242') {
  return {
    id,
    permissions: { has: (name) => needed.includes(name) },
    roles: { cache: { has: () => false } }
  };
}

/** Compte de test + cookie de session, sans passer par Discord. */
async function cookieFor(username, userId) {
  const { hash, salt } = await auth.hashPassword('mot-de-passe-de-test');
  database.createWebUser({ userId, username, passwordHash: hash, passwordSalt: salt });
  const result = await auth.login({ username, password: 'mot-de-passe-de-test' });
  assert.equal(result.ok, true);
  // `sessionCookie` renvoie « nom=valeur; attributs » : on ne garde que la paire.
  return result.cookie.split(';')[0];
}

test('POST /api/levels : session staff autorisée sans jeton', async () => {
  const client = fakeDiscord({ member: memberWith(['ManageChannels']) });

  await withServer(async ({ base }) => {
    const cookie = await cookieFor('swann', '424242424242424242');

    const before = await (await fetch(`${base}/api/levels`, { headers: { cookie } })).json();
    assert.equal(before.canWrite, true);
    assert.equal(before.user, 'swann');

    const response = await fetch(`${base}/api/levels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', cookie },
      body: JSON.stringify({ cooldownMs: 180000, roles: [{ level: 7, roleId: '333333333333333333' }] })
    });

    assert.equal(response.status, 200);
    assert.equal(getLevelSettings(GUILD).cooldownMs, 180000);

    database.setGuildSetting(GUILD, 'leveling_cooldown_ms', '60000');
  }, client);
});

test('POST /api/levels : session sans permission reste en lecture seule', async () => {
  // Membre du serveur, mais sans permission de gestion : un joueur qui crée
  // un compte pour consulter la courbe ne doit pas pouvoir écrire.
  const client = fakeDiscord({ member: memberWith([]) });

  await withServer(async ({ base }) => {
    const cookie = await cookieFor('simple-joueur', '515151515151515151');

    const state = await (await fetch(`${base}/api/levels`, { headers: { cookie } })).json();
    assert.equal(state.canWrite, false);
    assert.equal(state.user, 'simple-joueur');

    const response = await fetch(`${base}/api/levels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', cookie },
      body: JSON.stringify({ cooldownMs: 180000, roles: [] })
    });

    assert.equal(response.status, 401);
    assert.equal(getLevelSettings(GUILD).cooldownMs, 60000);
  }, client);
});

test('POST /api/levels : session d’un non-membre refusée', async () => {
  const client = fakeDiscord({ member: null });

  await withServer(async ({ base }) => {
    const cookie = await cookieFor('inconnu', '616161616161616161');

    const response = await fetch(`${base}/api/levels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', cookie },
      body: JSON.stringify({ cooldownMs: 180000, roles: [] })
    });

    assert.equal(response.status, 401);
  }, client);
});

test('une panne Discord lors du contrôle de staff laisse une trace', async () => {
  // « Pas membre » (10007) est normal et reste silencieux ; une panne d'API,
  // elle, doit être visible : sinon un refus d'accès ne se distingue pas d'un
  // simple manque de droits.
  // `fakeDiscord` fabrique un serveur neuf à chaque `get` : on remplace carrément
  // la recherche de serveur pour que l'appel de `members.fetch` soit bien celui
  // qu'utilise `memberIsStaff`.
  const client = {
    guilds: {
      cache: {
        get: id => (id === GUILD ? {
          id,
          ownerId: '999',
          members: {
            async fetch() {
              throw new Error('Discord injoignable (test)');
            }
          }
        } : undefined)
      }
    }
  };

  await withServer(async ({ base }) => {
    const cookie = await cookieFor('panne', '818181818181818181');

    const response = await fetch(`${base}/api/levels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', cookie },
      body: JSON.stringify({ cooldownMs: 180000, roles: [] })
    });

    // Le refus reste un refus : l'incident ne doit pas ouvrir les droits.
    assert.equal(response.status, 401);

    const logged = fs.readFileSync(path.join(LOG_DIR, 'bot.log'), 'utf8');
    assert.match(logged, /Invérifiable|invérifiable/);
    assert.match(logged, /Discord injoignable \(test\)/);
  }, client);
});

test('POST /api/levels : le propriétaire du serveur passe', async () => {
  const client = fakeDiscord({ member: memberWith([]), ownerId: '717171717171717171' });

  await withServer(async ({ base }) => {
    const cookie = await cookieFor('patron', '717171717171717171');

    const response = await fetch(`${base}/api/levels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', cookie },
      body: JSON.stringify({ cooldownMs: 90000, roles: [] })
    });

    assert.equal(response.status, 200);
    database.setGuildSetting(GUILD, 'leveling_cooldown_ms', '60000');
  }, client);
});

test('les pages et les fichiers statiques portent les en-têtes de sécurité', async () => {
  await withServer(async ({ base }) => {
    // Le proxy public renvoie ces fichiers tels quels : sans `nosniff`, un
    // navigateur peut interpréter un fichier comme un autre type, et sans
    // `Referrer-Policy` l'URL d'une page de compte part chez les sites tiers.
    for (const target of ['/', '/levels', '/style.css', '/favicon.svg']) {
      const response = await fetch(base + target);
      assert.equal(response.status, 200, target);
      assert.equal(response.headers.get('x-content-type-options'), 'nosniff', target);
      assert.equal(response.headers.get('referrer-policy'), 'no-referrer', target);
    }
  });
});

test('chaque page reçoit une CSP qui autorise son script inline', async () => {
  const crypto = require('node:crypto');

  await withServer(async ({ base }) => {
    for (const page of ['/', '/terms', '/privacy', '/logs', '/levels', '/modules', '/account']) {
      const response = await fetch(base + page);
      assert.equal(response.status, 200, page);

      const policy = response.headers.get('content-security-policy');
      assert.ok(policy, `pas de CSP sur ${page}`);
      assert.match(policy, /default-src 'self'/, page);
      assert.match(policy, /frame-ancestors 'none'/, page);
      assert.match(policy, /object-src 'none'/, page);
      assert.match(policy, /base-uri 'none'/, page);
      // Aucune origine distante : le site ne charge que ses propres fichiers.
      assert.ok(!/https?:\/\//.test(policy), `${page} autorise une origine distante`);

      // Le hash annoncé doit correspondre au script réellement servi, sinon le
      // navigateur bloquerait le script de la page. Certaines pages (index,
      // terms, privacy) n'en ont aucun.
      const html = await response.text();
      const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)]
        .filter(match => match[1].trim());
      assert.ok(inline.length <= 1, `${page} n'a droit qu'à un script inline`);

      if (!inline.length) {
        assert.ok(!policy.includes('sha256-'), `${page} annonce un hash sans script`);
        continue;
      }

      const digest = crypto.createHash('sha256').update(inline[0][1], 'utf8').digest('base64');
      assert.ok(policy.includes(`'sha256-${digest}'`), `hash absent de la CSP de ${page}`);
    }
  });
});

test('une CSP sans script inline n\'ajoute pas de hash', () => {
  const { contentSecurityPolicy } = require('../src/web/server');
  const policy = contentSecurityPolicy('<p>rien</p>');
  assert.ok(!policy.includes('sha256-'), policy);
  assert.match(policy, /script-src 'self'$/);
});

test('un POST venu d\'une origine tierce est refusé', async () => {
  await withServer(async ({ base }) => {
    // Le navigateur joint l'origine à toute requête inter-site : si elle ne
    // correspond pas au site servi, le cookie de session ne doit pas servir.
    const hostile = await fetch(`${base}/api/levels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://exemple.test' },
      body: JSON.stringify({ cooldownMs: 90000, roles: [] })
    });
    assert.equal(hostile.status, 403);
    assert.equal((await hostile.json()).error, 'origin');

    // Même origine : la requête passe le contrôle et aboutit avec le jeton.
    const same = await fetch(`${base}/api/levels`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: base,
        'X-Dashboard-Token': 'jeton-de-test'
      },
      body: JSON.stringify({ cooldownMs: 60000, roles: [{ level: 5, roleId: '111111111111111111' }] })
    });
    assert.equal(same.status, 200);
    database.setGuildSetting(GUILD, 'leveling_cooldown_ms', '60000');
  });
});

test('un accès direct en clair est renvoyé vers l\'URL publique HTTPS', async () => {
  const previous = config.dashboardUrl;
  // `dashboardUrl` renseignée : le port du bot derrière le proxy ne doit plus
  // servir de point d'entrée en HTTP.
  config.dashboardUrl = 'https://exemple.test';

  try {
    await withServer(async ({ base }) => {
      const response = await fetch(`${base}/levels`, { redirect: 'manual' });
      assert.equal(response.status, 308);
      assert.equal(response.headers.get('location'), 'https://exemple.test/levels');

      // `/healthz` reste joignable en clair : le déploiement y lit la révision.
      const health = await fetch(`${base}/healthz`, { redirect: 'manual' });
      assert.equal(health.status, 200);
      assert.equal((await health.json()).ok, true);
    });
  } finally {
    config.dashboardUrl = previous;
  }
});

test('le favicon est servi et référencé par toutes les pages', async () => {
  await withServer(async ({ base }) => {
    const icon = await fetch(`${base}/favicon.svg`);
    assert.equal(icon.status, 200);
    assert.match(icon.headers.get('content-type'), /image\/svg\+xml/);

    for (const page of ['/', '/terms', '/privacy', '/logs', '/levels', '/modules', '/account']) {
      const html = await (await fetch(base + page)).text();
      assert.match(html, /<link rel="icon" href="favicon\.svg" type="image\/svg\+xml">/, page);
    }
  });
});

test('/healthz annonce la révision déployée', async () => {
  await withServer(async ({ base }) => {
    const payload = await (await fetch(`${base}/healthz`)).json();
    assert.equal(payload.ok, true);
    // Lancé depuis un clone local, `.deploy-sha` n'existe pas : le champ vaut
    // `null`, et la clé est toujours présente pour que le script de
    // déploiement puisse la lire sans test de forme.
    assert.ok('sha' in payload);
    assert.ok(payload.sha === null || /^[0-9a-f]{7}$/.test(payload.sha), String(payload.sha));
  });
});

test('GET /api/logs caviarde les identifiants Discord', async () => {
  const file = path.join(LOG_DIR, 'bot.log');
  const original = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(
    file,
    [
      '[2026-12-01T10:00:00.000Z] [INFO] Connecté en tant que nebula (1578129366968303777)',
      '[2026-12-01T10:00:01.000Z] [INFO] Réglages enregistrés par 1575213853204152524',
      ''
    ].join('\n'),
    'utf8'
  );

  try {
    await withServer(async ({ base }) => {
      const text = await (await fetch(`${base}/api/logs`)).text();
      // L'identifiant complet ne doit apparaître ni dans le JSON ni dans un
      // champ annexe : la page publique est ouverte à tous.
      assert.ok(!text.includes('1578129366968303777'), text);
      assert.ok(!text.includes('1575213853204152524'), text);

      const payload = JSON.parse(text);
      assert.match(payload.entries[0].message, /1578…3777/);
      assert.match(payload.entries[1].message, /1575…2524/);
    });
  } finally {
    fs.writeFileSync(file, original, 'utf8');
  }
});

test('POST /api/logs/clear exige un droit de propriétaire', async () => {
  const file = path.join(LOG_DIR, 'bot.log');
  const original = fs.readFileSync(file, 'utf8');

  try {
    await withServer(async ({ base }) => {
      // Anonyme : 401. Le jeton du tableau de bord, lui, vaut écriture.
      const anonymous = await fetch(`${base}/api/logs/clear`, { method: 'POST' });
      assert.equal(anonymous.status, 401);
      assert.equal(fs.readFileSync(file, 'utf8'), original);

      const cleared = await fetch(`${base}/api/logs/clear`, {
        method: 'POST',
        headers: { Authorization: 'Bearer jeton-de-test' }
      });
      assert.equal(cleared.status, 200);
      assert.equal((await cleared.json()).cleared, true);

      // La purge laisse une seule ligne : celle qui la raconte.
      const after = fs.readFileSync(file, 'utf8');
      assert.match(after, /Journaux vidés par/);
      assert.ok(!after.includes('Bot connecté'), after);

      // Rien à vider : la route reste idempotente.
      const again = await fetch(`${base}/api/logs/clear`, {
        method: 'POST',
        headers: { Authorization: 'Bearer jeton-de-test' }
      });
      assert.equal(again.status, 200);
    });
  } finally {
    fs.writeFileSync(file, original, 'utf8');
  }
});

test('POST /api/logs/clear refuse une méthode inattendue', async () => {
  await withServer(async ({ base }) => {
    const response = await fetch(`${base}/api/logs/clear`);
    assert.equal(response.status, 405);
  });
});

test('GET /api/logs annonce si la session peut purger', async () => {
  await withServer(async ({ base }) => {
    const anonymous = await (await fetch(`${base}/api/logs`)).json();
    assert.equal(anonymous.canClear, false);

    const scripted = await (await fetch(`${base}/api/logs`, {
      headers: { Authorization: 'Bearer jeton-de-test' }
    })).json();
    assert.equal(scripted.canClear, true);
  });
});

test('caviardage : un identifiant n\'est masqué qu\'à sa juste place', () => {
  const { redactIds } = require('../src/utils/logparse');

  assert.equal(redactIds('1575213853204152524'), '1575…2524');
  // Un nombre plus court reste lisible : un niveau d'XP ou une durée n'est
  // pas un identifiant.
  assert.equal(redactIds('60000 ms'), '60000 ms');
  assert.equal(redactIds('niveau 100'), 'niveau 100');
  // Noyé dans une suite de chiffres plus longue, ce n'est pas un flocon.
  assert.equal(redactIds('1231575213853204152524'), '1231575213853204152524');
  // Deux identifiants dans la même phrase.
  assert.equal(redactIds('a 111111111111111111 b 222222222222222222'), 'a 1111…1111 b 2222…2222');
});

test('port : variables d\'environnement prioritaires', () => {
  const previous = { SERVER_PORT: process.env.SERVER_PORT, PORT: process.env.PORT };
  try {
    delete process.env.SERVER_PORT;
    delete process.env.PORT;
    assert.equal(envPort(), config.dashboardPort || 25718);

    process.env.PORT = '3000';
    assert.equal(envPort(), 3000);

    process.env.SERVER_PORT = '4000';
    assert.equal(envPort(), 4000);
  } finally {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});
