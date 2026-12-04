/**
 * Petit serveur HTTP du bot : sert le site de vérification (dossier `site/`)
 * et expose les routes de données du site.
 *
 *   GET  /api/logs      journaux d'exécution, au format attendu par la page
 *   GET  /api/levels    réglages XP effectifs
 *   POST /api/levels    enregistre les réglages (compte staff requis)
 *   GET  /api/modules   réglages des modules
 *   POST /api/modules   enregistre les modules (compte staff requis)
 *   POST /api/register  crée un compte à partir d'un code de /site-link
 *   POST /api/login     ouvre une session
 *   POST /api/logout    ferme la session
 *   GET  /api/session   compte connecté, serveurs et consentements
 *   POST /api/consent   accepte un document pour un serveur
 *
 * `node:http` uniquement : le bot n'a pas de dépendance supplémentaire à
 * installer, et une panne du site ne doit jamais empêcher Discord de tourner.
 */
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');

const config = require('../config');
const logger = require('../utils/logger');
const { readLogPayload, renderLogScript } = require('../utils/logparse');
const {
  validateLevelSettings,
  getLevelSettings,
  applyLevelSettings
} = require('../utils/levelSettings');
const { getModuleState, validateModules, applyModules } = require('../utils/modules');
const { isStaffMember } = require('../utils/permissions');
const db = require('../utils/database');
const auth = require('./auth');
const consents = require('../utils/consents');

const ROOT = path.join(__dirname, '..', '..');
const SITE_DIR = path.join(ROOT, 'site');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};

// Entrées autorisées à la racine du site : pas de liste de répertoire.
const PAGES = {
  '/': 'index.html',
  '/index.html': 'index.html',
  '/terms': 'terms.html',
  '/privacy': 'privacy.html',
  '/logs': 'logs.html',
  '/levels': 'levels.html',
  '/modules': 'modules.html',
  '/account': 'account.html',
  '/compte': 'account.html'
};

// Client Discord, transmis par src/index.js. Sert à vérifier qu'un compte
// connecté est bien membre du staff du serveur qu'il veut modifier.
let defaultClient = null;

const MAX_BODY_BYTES = 32 * 1024;
// Une réponse de compte contient des données personnelles : jamais de cache.
const NO_STORE = { 'Cache-Control': 'no-store' };
const DEFAULT_PORT = 25718;

function envPort() {
  for (const name of ['SERVER_PORT', 'PORT']) {
    const value = Number(process.env[name]);
    if (Number.isInteger(value) && value > 0 && value < 65536) return value;
  }

  const configured = Number(config.dashboardPort);
  return Number.isInteger(configured) && configured > 0 && configured < 65536 ? configured : DEFAULT_PORT;
}

function send(res, status, body, type = 'text/plain; charset=utf-8', extra = {}) {
  res.writeHead(status, {
    'Content-Type': type,
    'Content-Length': Buffer.byteLength(body),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    ...extra
  });
  res.end(body);
}

function sendJson(res, status, payload, extra = {}) {
  send(res, status, JSON.stringify(payload), 'application/json; charset=utf-8', extra);
}

/**
 * Lit et décode le corps JSON d'une requête.
 * Forme : { ok: true, value } ou { ok: false, status, error }.
 */
async function readJsonBody(req) {
  let body;
  try {
    body = await readBody(req);
  } catch (error) {
    return { ok: false, status: error.status || 400, error: error.message };
  }

  try {
    return { ok: true, value: JSON.parse(body || '{}') };
  } catch {
    return { ok: false, status: 400, error: 'JSON invalide.' };
  }
}

/**
 * Vrai si la requête porte le jeton de tableau de bord.
 */
function hasDashboardToken(req) {
  return Boolean(config.dashboardToken) && tokenMatches(config.dashboardToken, bearer(req));
}

/**
 * Jeton attendu dans l'en-tête `Authorization: Bearer …` (ou `X-Dashboard-Token`).
 * Comparaison à temps constant : la longueur est masquée par un condensat.
 */
function tokenMatches(expected, given) {
  if (!expected || !given) return false;
  const a = crypto.createHash('sha256').update(String(expected)).digest();
  const b = crypto.createHash('sha256').update(String(given)).digest();
  return crypto.timingSafeEqual(a, b);
}

/**
 * Vrai si le compte connecté est membre du staff du serveur visé :
 * propriétaire, permission « Gérer les salons » / administrateur, ou rôle
 * listé dans `config.staffRoleIds`. Sans client Discord (site seul), la
 * réponse est toujours fausse : seul le jeton peut alors écrire.
 */
async function memberIsStaff(user, guildId, client) {
  if (!user || !guildId || !client) return false;

  const guild = client.guilds?.cache?.get(guildId);
  if (!guild) return false;
  if (guild.ownerId && guild.ownerId === user.userId) return true;

  try {
    const member = await guild.members.fetch(user.userId);
    return isStaffMember(member, member.permissions);
  } catch {
    // Pas membre du serveur, ou Discord injoignable : on refuse.
    return false;
  }
}

/**
 * Écriture autorisée sur un serveur : jeton de tableau de bord (scripts,
 * tests, opérateur) ou session d'un compte staff de ce serveur.
 */
async function mayWriteGuild(req, guildId, client) {
  if (hasDashboardToken(req)) return true;
  return memberIsStaff(auth.currentUser(req), guildId, client);
}

function bearer(req) {
  const header = req.headers['authorization'] || '';
  const match = /^Bearer\s+(.+)$/i.exec(String(header).trim());
  if (match) return match[1].trim();
  const alt = req.headers['x-dashboard-token'];
  return typeof alt === 'string' ? alt.trim() : '';
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;

    req.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Corps de requête trop volumineux.'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/**
 * Chemin disque d'un fichier du site, ou null si hors périmètre.
 */
function resolveStatic(pathname) {
  const page = PAGES[pathname];
  const rel = page || pathname.replace(/^\/+/, '');
  if (!rel) return null;

  const target = path.resolve(SITE_DIR, rel);
  const base = path.resolve(SITE_DIR);

  // path.resolve neutralise `..` : on vérifie malgré tout le préfixe, ce qui
  // couvre les séparateurs Windows et les chemins absolus.
  if (target !== base && !target.startsWith(base + path.sep)) return null;

  const ext = path.extname(target).toLowerCase();
  if (!TYPES[ext]) return null;

  return { file: target, type: TYPES[ext] };
}

function serveStatic(req, res, pathname, search) {
  const found = resolveStatic(pathname);
  if (!found) return send(res, 404, 'Page introuvable.');

  fs.readFile(found.file, (error, content) => {
    if (error) {
      if (error.code === 'ENOENT') return send(res, 404, 'Page introuvable.');
      logger.error(`[site] Lecture impossible de ${found.file} : ${error.message}`);
      return send(res, 500, 'Erreur interne.');
    }

    const headers = { 'Cache-Control': 'no-cache' };
    if (req.method === 'HEAD') {
      res.writeHead(200, { 'Content-Type': found.type, 'Content-Length': content.length, ...headers });
      return res.end();
    }

    res.writeHead(200, { 'Content-Type': found.type, 'Content-Length': content.length, ...headers });
    res.end(content);
  });
}

function logFile() {
  // Même résolution que src/utils/logger.js : relatif à la racine du projet,
  // absolu accepté tel quel.
  return path.resolve(ROOT, config.logDir || 'logs', 'bot.log');
}

function handleLogsApi(res, url) {
  const requested = Number(url.searchParams.get('limit'));
  const limit = Number.isInteger(requested) && requested > 0 ? Math.min(requested, 5000) : 0;

  try {
    const payload = readLogPayload(logFile(), { limit, source: 'logs/bot.log' });
    sendJson(res, 200, payload);
  } catch (error) {
    logger.error(`[site] Journaux illisibles : ${error.message}`);
    sendJson(res, 500, { error: 'Journal illisible.' });
  }
}

/**
 * /logs-data.js : même contenu que le fichier généré par `npm run site:logs`,
 * mais calculé à la demande. La page « Journaux » le charge déjà comme un
 * script, il suffit donc de le servir ici pour obtenir des données vivantes.
 */
function handleLogsScript(res, url) {
  const requested = Number(url.searchParams.get('limit'));
  const limit = Number.isInteger(requested) && requested > 0 ? Math.min(requested, 5000) : 0;

  try {
    const payload = readLogPayload(logFile(), { limit, source: 'logs/bot.log' });
    send(res, 200, renderLogScript(payload), TYPES['.js'], { 'Cache-Control': 'no-store' });
  } catch (error) {
    logger.error(`[site] Journaux illisibles : ${error.message}`);
    send(res, 500, '// Journal illisible.\n', TYPES['.js']);
  }
}

async function handleGetLevels(req, res, url, client) {
  const guildId = requestedGuild(url) || config.guildId;
  const settings = getLevelSettings(guildId);

  sendJson(res, 200, {
    ...settings,
    canWrite: await mayWriteGuild(req, guildId, client),
    // `user` permet à la page d'annoncer sous quel compte elle écrit ; `null`
    // quand l'écriture viendra d'un jeton ou qu'aucune session n'est ouverte.
    user: auth.currentUser(req)?.username ?? null,
    guildId: guildId || null
  });
}

async function handlePostLevels(req, res, url, client) {
  const guildId = requestedGuild(url) || config.guildId;
  if (!guildId) return sendJson(res, 400, { error: 'Aucun serveur ciblé.' });

  if (!(await mayWriteGuild(req, guildId, client))) {
    return sendJson(res, 401, { error: 'Connexion requise : compte staff du serveur ou jeton de tableau de bord.' });
  }

  const parsed = await readJsonBody(req);
  if (!parsed.ok) return sendJson(res, parsed.status, { error: parsed.error });

  const checked = validateLevelSettings(parsed.value);
  if (!checked.ok) return sendJson(res, 400, { error: checked.error });

  const saved = applyLevelSettings(guildId, checked.settings);
  logger.info(`[site] Réglages XP enregistrés (${guildId}) : ${saved.cooldownMs} ms, ${saved.roles.length} palier(s)`);

  sendJson(res, 200, saved);
}

/**
 * Serveur visé par la requête : `?guild=` si c'est un serveur connu du bot,
 * sinon celui de src/config.js. Le site ne peut donc rien écrire sur un
 * serveur qu'il ne connaît pas.
 */
function requestedGuild(url, fallback = null) {
  const wanted = url?.searchParams?.get('guild');
  if (!wanted) return fallback;
  return db.getGuilds().some(entry => entry.guildId === wanted) ? wanted : fallback;
}

async function handleGetModules(req, res, url, client) {
  const guildId = requestedGuild(url, config.guildId);
  if (!guildId) return sendJson(res, 404, { error: 'Aucun serveur ciblé.' });

  const state = getModuleState(guildId);
  sendJson(res, 200, {
    ...state,
    canWrite: await mayWriteGuild(req, guildId, client),
    user: auth.currentUser(req)?.username ?? null,
    guildId
  });
}

async function handlePostModules(req, res, url, client) {
  const guildId = requestedGuild(url, config.guildId);
  if (!guildId) return sendJson(res, 404, { error: 'Aucun serveur ciblé.' });

  if (!(await mayWriteGuild(req, guildId, client))) {
    return sendJson(res, 401, { error: 'Connexion requise : compte staff du serveur ou jeton de tableau de bord.' });
  }

  const parsed = await readJsonBody(req);
  if (!parsed.ok) return sendJson(res, parsed.status, { error: parsed.error });

  const checked = validateModules(parsed.value);
  if (!checked.ok) return sendJson(res, 400, { error: checked.error });

  const saved = applyModules(guildId, checked.patch);
  const keys = Object.keys(checked.patch);
  logger.info(`[site] Modules enregistrés (${guildId}) : ${keys.join(', ') || 'aucune modification'}`);

  sendJson(res, 200, { ...saved, canWrite: true, guildId });
}

/*
 * Comptes du site.
 */

function handleRegister(req, res) {
  return withJson(req, res, async body => {
    const result = await auth.register({
      username: body.username,
      password: body.password,
      code: body.code
    });

    if (!result.ok) return sendJson(res, statusForAuthError(result.error), { error: result.error }, NO_STORE);

    return sendJson(res, 200, { username: body.username, userId: result.userId }, {
      ...NO_STORE,
      'Set-Cookie': result.cookie
    });
  });
}

function handleLogin(req, res) {
  return withJson(req, res, async body => {
    const result = await auth.login({ username: body.username, password: body.password });
    if (!result.ok) return sendJson(res, 401, { error: result.error }, NO_STORE);

    return sendJson(res, 200, { userId: result.userId }, {
      ...NO_STORE,
      'Set-Cookie': result.cookie
    });
  });
}

function handleLogout(req, res) {
  return sendJson(res, 200, { ok: true }, { ...NO_STORE, 'Set-Cookie': auth.closeSession(req) });
}

/**
 * État de la session : compte connecté, serveurs connus et consentements
 * document par document. `?guild=` choisit le serveur dont on lit les accords.
 */
function handleSession(req, res, url) {
  const user = auth.currentUser(req);
  const guilds = db.getGuilds();
  const guildId = requestedGuild(url, guilds[0]?.guildId ?? null);

  if (!user) {
    return sendJson(res, 200, { authenticated: false, guilds, guildId, consent: null }, NO_STORE);
  }

  return sendJson(res, 200, {
    authenticated: true,
    user: { userId: user.userId, username: user.username },
    guilds,
    guildId,
    consent: guildId ? consents.consentState(user.userId, guildId) : null
  }, NO_STORE);
}

function handleConsent(req, res) {
  return withJson(req, res, async body => {
    const user = auth.currentUser(req);
    if (!user) return sendJson(res, 401, { error: 'auth' }, NO_STORE);

    const state = consents.acceptDocument(user.userId, String(body.guildId ?? ''), String(body.document ?? ''));
    if (!state) return sendJson(res, 400, { error: 'consent' }, NO_STORE);

    logger.info(`[site] Consentement ${body.document} v${consents.DOCUMENTS[body.document].version} (${user.username}, ${body.guildId})`);
    return sendJson(res, 200, { consent: state }, NO_STORE);
  });
}

/**
 * Décode le corps JSON puis délègue. Réponse 400 si le JSON est invalide.
 */
async function withJson(req, res, handler) {
  const parsed = await readJsonBody(req);
  if (!parsed.ok) return sendJson(res, parsed.status, { error: parsed.error }, NO_STORE);
  return handler(parsed.value);
}

function statusForAuthError(error) {
  if (error === 'code_invalid' || error === 'credentials') return 401;
  if (error === 'account_exists') return 409;
  return 400;
}

const ACCOUNT_ROUTES = new Set(['/api/register', '/api/login', '/api/logout', '/api/session', '/api/consent']);

function createHandler(client = null) {
  // Le client Discord permet d'autoriser un compte connecté membre du staff
  // du serveur visé. `startDashboard` le transmet ; les tests peuvent passer
  // un faux client.
  const discord = client ?? defaultClient;

  return async function handler(req, res) {
    let url;
    try {
      url = new URL(req.url, 'http://localhost');
    } catch {
      return send(res, 400, 'Requête invalide.');
    }

    const pathname = url.pathname;

    if (pathname === '/healthz') {
      return sendJson(res, 200, { ok: true, bot: Boolean(config.token) });
    }

    if (pathname === '/api/logs') {
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Méthode non autorisée.');
      return handleLogsApi(res, url);
    }

    if (pathname === '/logs-data.js') {
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Méthode non autorisée.');
      return handleLogsScript(res, url);
    }

    if (pathname === '/api/levels') {
      if (req.method === 'GET' || req.method === 'HEAD') return handleGetLevels(req, res, url, discord);
      if (req.method === 'POST') return handlePostLevels(req, res, url, discord);
      return sendJson(res, 405, { error: 'Méthode non autorisée.' });
    }

    if (pathname === '/api/modules') {
      if (req.method === 'GET' || req.method === 'HEAD') return handleGetModules(req, res, url, discord);
      if (req.method === 'POST') return handlePostModules(req, res, url, discord);
      return sendJson(res, 405, { error: 'Méthode non autorisée.' });
    }

    // Les routes de compte ont besoin d'un secret de signature : sans lui, les
    // sessions ouvertes ne pourraient jamais être vérifiées.
    if (pathname.startsWith('/api/') && ACCOUNT_ROUTES.has(pathname) && !auth.accountsAvailable()) {
      return sendJson(res, 503, {
        error: 'Comptes désactivés : renseigne `dashboardToken` dans src/config.local.js.'
      }, NO_STORE);
    }

    if (pathname === '/api/session') {
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Méthode non autorisée.');
      return handleSession(req, res, url);
    }

    if (pathname === '/api/register' && req.method === 'POST') return handleRegister(req, res);
    if (pathname === '/api/login' && req.method === 'POST') return handleLogin(req, res);
    if (pathname === '/api/logout' && req.method === 'POST') return handleLogout(req, res);
    if (pathname === '/api/consent' && req.method === 'POST') return handleConsent(req, res);

    if (ACCOUNT_ROUTES.has(pathname)) {
      return sendJson(res, 405, { error: 'Méthode non autorisée.' });
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return send(res, 405, 'Méthode non autorisée.');
    }

    if (pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'Route inconnue.' });

    return serveStatic(req, res, pathname, url.search);
  };
}

/**
 * Démarre le serveur. Ne lève jamais : en cas d'échec (port occupé, dossier
 * `site/` absent) le bot continue de fonctionner sans le site.
 */
function startDashboard(client = null) {
  // Le client Discord sert à vérifier qu'un compte connecté est bien staff du
  // serveur qu'il modifie. Sans lui (site démarré seul), seule la session
  // reste inutilisable en écriture : le jeton prend le relais.
  if (client) defaultClient = client;

  if (config.dashboardEnabled === false) {
    logger.info('[site] Désactivé (dashboardEnabled = false).');
    return null;
  }

  const port = envPort();
  const host = config.dashboardHost || '0.0.0.0';

  let server;
  try {
    server = http.createServer(createHandler(defaultClient));
  } catch (error) {
    logger.error(`[site] Création du serveur impossible : ${error.message}`);
    return null;
  }

  server.on('error', error => {
    if (error.code === 'EADDRINUSE') {
      logger.error(`[site] Port ${port} déjà utilisé : le site n'est pas servi.`);
    } else {
      logger.error(`[site] Erreur serveur : ${error.message}`);
    }
  });

  server.listen(port, host, () => {
    const mode = config.dashboardToken
      ? 'écriture par jeton ou compte staff'
      : (defaultClient ? 'écriture par compte staff' : 'lecture seule (ni jeton ni compte)');
    logger.info(`[site] Site et API sur http://${host}:${port} — ${mode}`);
  });

  return server;
}

module.exports = {
  DEFAULT_PORT,
  createHandler,
  startDashboard,
  envPort
};
