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
const access = require('./access');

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
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8'
};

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

let defaultClient = null;

const MAX_BODY_BYTES = 32 * 1024;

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

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer'
};

const CSP_DIRECTIVES = [
  "default-src 'self'",
  "img-src 'self' data:",
  "style-src 'self'",
  "font-src 'self'",
  "connect-src 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "object-src 'none'"
];
const INLINE_SCRIPT = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;

function contentSecurityPolicy(html = '') {
  const hashes = [];
  for (const match of html.matchAll(INLINE_SCRIPT)) {
    if (!match[1].trim()) continue;
    const digest = crypto.createHash('sha256').update(match[1], 'utf8').digest('base64');
    hashes.push(`'sha256-${digest}'`);
  }

  const scriptSrc = ["script-src 'self'", ...hashes].join(' ');
  return [...CSP_DIRECTIVES, scriptSrc].join('; ');
}

const DEFAULT_CSP = contentSecurityPolicy();

function originAllowed(req) {
  const origin = req.headers.origin;
  if (!origin) return true;

  const allowed = new Set();
  try {
    const configured = String(config.dashboardUrl || '').trim();
    if (configured) allowed.add(new URL(configured).origin);
  } catch {

  }

  const host = req.headers.host;
  if (host) {
    allowed.add(`http://${host}`);
    allowed.add(`https://${host}`);
  }

  return allowed.has(String(origin));
}

function canonicalOrigin() {
  try {
    const url = new URL(String(config.dashboardUrl || '').trim());
    return url.protocol === 'https:' ? url.origin : null;
  } catch {
    return null;
  }
}

function redirect(res, location) {
  res.writeHead(308, { Location: location, 'Content-Length': 0, ...SECURITY_HEADERS });
  res.end();
}

function send(res, status, body, type = 'text/plain; charset=utf-8', extra = {}) {
  res.writeHead(status, {
    'Content-Type': type,
    'Content-Length': Buffer.byteLength(body),
    ...SECURITY_HEADERS,
    ...extra
  });
  res.end(body);
}

function sendJson(res, status, payload, extra = {}) {
  send(res, status, JSON.stringify(payload), 'application/json; charset=utf-8', extra);
}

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

function hasDashboardToken(req) {
  return Boolean(config.dashboardToken) && tokenMatches(config.dashboardToken, bearer(req));
}

function tokenMatches(expected, given) {
  if (!expected || !given) return false;
  const a = crypto.createHash('sha256').update(String(expected)).digest();
  const b = crypto.createHash('sha256').update(String(given)).digest();
  return crypto.timingSafeEqual(a, b);
}

async function memberIsStaff(user, guildId, client) {
  if (!user || !guildId || !client) return false;

  const guild = client.guilds?.cache?.get(guildId);
  if (!guild) return false;
  if (guild.ownerId && guild.ownerId === user.userId) return true;

  try {
    const member = await guild.members.fetch(user.userId);
    return isStaffMember(member, member.permissions);
  } catch (error) {

    if (error?.code === 10_007 || error?.status === 404) return false;

    logger.warn(`[site] Staff de ${guildId} invérifiable pour ${user.userId} : ${error?.message || error}`);
    return false;
  }
}

async function guildAccess(req, guildId, client) {
  if (hasDashboardToken(req)) return 'write';

  const user = auth.currentUser(req);
  if (!user || !guildId) return 'none';

  const staff = await memberIsStaff(user, guildId, client);
  return access.resolveLevel(user.userId, guildId, { staff });
}

async function mayWriteGuild(req, guildId, client) {
  return access.canWrite(await guildAccess(req, guildId, client));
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

function resolveStatic(pathname) {
  const page = PAGES[pathname];
  const rel = page || pathname.replace(/^\/+/, '');
  if (!rel) return null;

  const target = path.resolve(SITE_DIR, rel);
  const base = path.resolve(SITE_DIR);

  if (target !== base && !target.startsWith(base + path.sep)) return null;

  const ext = path.extname(target).toLowerCase();
  if (!TYPES[ext]) return null;

  return { file: target, type: TYPES[ext] };
}

const ASSETS = ['fonts.css', 'style.css', 'i18n.js', 'lang/en.js', 'lang/fr.js'];
const ASSET_VERSIONS = new Map();

function assetVersion(name) {
  const file = path.join(SITE_DIR, name);
  try {
    const { mtimeMs, size } = fs.statSync(file);
    const cached = ASSET_VERSIONS.get(name);
    if (cached && cached.mtimeMs === mtimeMs && cached.size === size) return cached.version;

    const version = crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex').slice(0, 8);
    ASSET_VERSIONS.set(name, { mtimeMs, size, version });
    return version;
  } catch {
    return null;
  }
}

function versionAssets(html) {
  return ASSETS.reduce((out, name) => {
    const version = assetVersion(name);
    if (!version) return out;
    for (const attribute of ['href', 'src']) {
      out = out.split(`${attribute}="${name}"`).join(`${attribute}="${name}?v=${version}"`);
    }
    return out;
  }, html);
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

    const html = found.type.startsWith('text/html') ? versionAssets(content.toString('utf8')) : null;
    const body = html === null ? content : Buffer.from(html, 'utf8');

    const headers = { 'Cache-Control': 'no-cache', ...SECURITY_HEADERS };

    if (html !== null) headers['Content-Security-Policy'] = contentSecurityPolicy(html);
    res.writeHead(200, { 'Content-Type': found.type, 'Content-Length': body.length, ...headers });
    res.end(req.method === 'HEAD' ? undefined : body);
  });
}

function deployedSha() {
  try {
    const sha = fs.readFileSync(path.join(ROOT, '.deploy-sha'), 'utf8').trim();
    return /^[0-9a-f]{7,40}$/i.test(sha) ? sha.slice(0, 7) : null;
  } catch {
    return null;
  }
}

function healthPayload(discord = null) {
  let database = false;
  try {
    database = Boolean(db.db.prepare('SELECT 1 AS ok').get()?.ok);
  } catch {
    database = false;
  }

  const ready = Boolean(discord?.isReady?.());
  const payload = {
    ok: true,
    bot: ready || Boolean(config.token),
    ready,
    database,
    uptime: Math.round(process.uptime()),
    sha: deployedSha()
  };

  if (!database) payload.ok = false;
  return payload;
}

function logFile() {

  return path.resolve(ROOT, config.logDir || 'logs', 'bot.log');
}

function canClearLogs(req) {
  if (hasDashboardToken(req)) return true;
  const user = auth.currentUser(req);
  return Boolean(user && access.isWebOwner(user.userId));
}

function handleClearLogs(req, res) {
  if (!canClearLogs(req)) {
    const user = auth.currentUser(req);
    return sendJson(res, user ? 403 : 401, { error: user ? 'forbidden' : 'auth' }, NO_STORE);
  }

  const file = logFile();
  let cleared = false;

  try {
    if (fs.existsSync(file) && fs.statSync(file).size > 0) {
      fs.truncateSync(file, 0);
      cleared = true;
    }
  } catch (error) {
    logger.error(`[site] Purge du journal impossible : ${error.message}`);
    return sendJson(res, 500, { error: 'Journal illisible.' }, NO_STORE);
  }

  const who = auth.currentUser(req)?.username || 'jeton de tableau de bord';
  logger.info(`[site] Journaux vidés par ${who}`);

  return sendJson(res, 200, { ok: true, cleared }, NO_STORE);
}

function handleLogsApi(req, res, url) {
  const requested = Number(url.searchParams.get('limit'));
  const limit = Number.isInteger(requested) && requested > 0 ? Math.min(requested, 5000) : 0;

  try {
    const payload = readLogPayload(logFile(), { limit, source: 'logs/bot.log' });
    sendJson(res, 200, { ...payload, canClear: canClearLogs(req) });
  } catch (error) {
    logger.error(`[site] Journaux illisibles : ${error.message}`);
    sendJson(res, 500, { error: 'Journal illisible.' });
  }
}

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
  const level = await guildAccess(req, guildId, client);

  sendJson(res, 200, {
    ...settings,
    access: level,
    canWrite: access.canWrite(level),

    user: auth.currentUser(req)?.username ?? null,
    guildId: guildId || null
  });
}

async function handlePostLevels(req, res, url, client) {
  const guildId = requestedGuild(url) || config.guildId;
  if (!guildId) return sendJson(res, 400, { error: 'Aucun serveur ciblé.' });

  if (!(await mayWriteGuild(req, guildId, client))) {
    return sendJson(res, 401, { error: 'Connexion requise : compte staff du serveur, accès en écriture ou jeton de tableau de bord.' });
  }

  const parsed = await readJsonBody(req);
  if (!parsed.ok) return sendJson(res, parsed.status, { error: parsed.error });

  const checked = validateLevelSettings(parsed.value);
  if (!checked.ok) return sendJson(res, 400, { error: checked.error });

  const saved = applyLevelSettings(guildId, checked.settings);
  logger.info(`[site] Réglages XP enregistrés (${guildId}) : ${saved.cooldownMs} ms, ${saved.roles.length} palier(s)`);

  sendJson(res, 200, saved);
}

function requestedGuild(url, fallback = null) {
  const wanted = url?.searchParams?.get('guild');
  if (!wanted) return fallback;
  return db.getGuilds().some(entry => entry.guildId === wanted) ? wanted : fallback;
}

async function handleGetModules(req, res, url, client) {
  const guildId = requestedGuild(url, config.guildId);
  if (!guildId) return sendJson(res, 404, { error: 'Aucun serveur ciblé.' });

  const state = getModuleState(guildId);
  const level = await guildAccess(req, guildId, client);
  sendJson(res, 200, {
    ...state,
    access: level,
    canWrite: access.canWrite(level),
    user: auth.currentUser(req)?.username ?? null,
    guildId
  });
}

async function handlePostModules(req, res, url, client) {
  const guildId = requestedGuild(url, config.guildId);
  if (!guildId) return sendJson(res, 404, { error: 'Aucun serveur ciblé.' });

  if (!(await mayWriteGuild(req, guildId, client))) {
    return sendJson(res, 401, { error: 'Connexion requise : compte staff du serveur, accès en écriture ou jeton de tableau de bord.' });
  }

  const parsed = await readJsonBody(req);
  if (!parsed.ok) return sendJson(res, parsed.status, { error: parsed.error });

  const checked = validateModules(parsed.value);
  if (!checked.ok) return sendJson(res, 400, { error: checked.error });

  const saved = applyModules(guildId, checked.patch);
  const keys = Object.keys(checked.patch);
  logger.info(`[site] Modules enregistrés (${guildId}) : ${keys.join(', ') || 'aucune modification'}`);

  sendJson(res, 200, { ...saved, access: 'write', canWrite: true, guildId });
}

const LOGIN_WINDOW_MS = 15 * 60 * 1000;

const LOGIN_MAX_FAILURES = 5;
const LOGIN_MAX_IP_FAILURES = 20;

const LOGIN_MAX_KEYS = 5000;
const LOGIN_ATTEMPTS = new Map();

const REGISTER_WINDOW_MS = 60 * 60 * 1000;
const REGISTER_MAX_PER_IP = 8;

function clientIp(req) {
  if (config.trustProxy) {
    const cf = String(req?.headers?.['cf-connecting-ip'] ?? '').trim();
    if (cf) return cf;

    const hops = String(req?.headers?.['x-forwarded-for'] ?? '')
      .split(',')
      .map(part => part.trim())
      .filter(Boolean);
    if (hops.length) return hops[hops.length - 1];
  }

  return req?.socket?.remoteAddress || req?.connection?.remoteAddress || 'inconnue';
}

function loginKeys(req, username) {
  const name = String(username ?? '').trim().toLowerCase();
  return [`ip:${clientIp(req)}`, name ? `user:${name}` : null].filter(Boolean);
}

function loginLimit(key) {
  if (key.startsWith('register:')) return REGISTER_MAX_PER_IP;
  return key.startsWith('ip:') ? LOGIN_MAX_IP_FAILURES : LOGIN_MAX_FAILURES;
}

function attemptWindow(key) {
  return key.startsWith('register:') ? REGISTER_WINDOW_MS : LOGIN_WINDOW_MS;
}

function registerKeys(req) {
  return [`register:${clientIp(req)}`];
}

function loginBlocked(keys, at = Date.now()) {
  let worst = 0;
  for (const key of keys) {
    const window = attemptWindow(key);
    const stamps = (LOGIN_ATTEMPTS.get(key) ?? []).filter(t => at - t < window);
    if (stamps.length < loginLimit(key)) continue;

    const wait = window - (at - Math.min(...stamps));
    if (wait > worst) worst = wait;
  }
  return worst;
}

function recordLoginFailure(keys, at = Date.now()) {
  if (LOGIN_ATTEMPTS.size >= LOGIN_MAX_KEYS) {
    for (const [key, stamps] of LOGIN_ATTEMPTS) {
      if (!stamps.some(t => at - t < attemptWindow(key))) LOGIN_ATTEMPTS.delete(key);
    }
  }

  for (const key of keys) {
    const stamps = (LOGIN_ATTEMPTS.get(key) ?? []).filter(t => at - t < attemptWindow(key));
    stamps.push(at);
    LOGIN_ATTEMPTS.set(key, stamps);
  }
}

function clearLoginFailures(keys) {
  for (const key of keys) LOGIN_ATTEMPTS.delete(key);
}

function resetLoginAttempts() {
  LOGIN_ATTEMPTS.clear();
}

function handleRegister(req, res) {
  return withJson(req, res, async body => {
    const keys = registerKeys(req);

    const retryInMs = loginBlocked(keys);
    if (retryInMs > 0) {
      return sendJson(res, 429, { error: 'too_many_attempts' }, {
        ...NO_STORE,
        'Retry-After': String(Math.ceil(retryInMs / 1000))
      });
    }

    const result = await auth.register({
      username: body.username,
      password: body.password,
      code: body.code,
      secure: auth.isSecureRequest(req)
    });

    if (!result.ok) recordLoginFailure(keys);

    if (!result.ok) return sendJson(res, statusForAuthError(result.error), { error: result.error }, NO_STORE);

    return sendJson(res, 200, { username: body.username, userId: result.userId }, {
      ...NO_STORE,
      'Set-Cookie': result.cookie
    });
  });
}

function handleLogin(req, res) {
  return withJson(req, res, async body => {
    const keys = loginKeys(req, body.username);

    const retryInMs = loginBlocked(keys);
    if (retryInMs > 0) {
      return sendJson(res, 429, { error: 'too_many_attempts' }, {
        ...NO_STORE,
        'Retry-After': String(Math.ceil(retryInMs / 1000))
      });
    }

    const result = await auth.login({
      username: body.username,
      password: body.password,
      secure: auth.isSecureRequest(req)
    });

    if (!result.ok) {
      recordLoginFailure(keys);
      return sendJson(res, 401, { error: result.error }, NO_STORE);
    }

    clearLoginFailures(keys);
    return sendJson(res, 200, { userId: result.userId }, {
      ...NO_STORE,
      'Set-Cookie': result.cookie
    });
  });
}

function handleLogout(req, res) {
  return sendJson(res, 200, { ok: true }, { ...NO_STORE, 'Set-Cookie': auth.closeSession(req) });
}

function handleSession(req, res, url, client = null) {
  const user = auth.currentUser(req);
  const guilds = db.getGuilds();
  const guildId = requestedGuild(url, guilds[0]?.guildId ?? config.guildId ?? null);

  if (!user) {
    return sendJson(res, 200, { authenticated: false, guilds, guildId, consent: null, access: 'none' }, NO_STORE);
  }

  return guildAccess(req, guildId, client).then((level) => sendJson(res, 200, {
    authenticated: true,
    user: { userId: user.userId, username: user.username },
    guilds,
    guildId,
    consent: guildId ? consents.consentState(user.userId, guildId) : null,

    access: level,
    canWrite: access.canWrite(level),
    owner: access.isWebOwner(user.userId)
  }, NO_STORE));
}

function requireOwner(req, res) {
  const user = auth.currentUser(req);
  if (!user) {
    sendJson(res, 401, { error: 'auth' }, NO_STORE);
    return null;
  }

  if (!access.isWebOwner(user.userId)) {
    sendJson(res, 403, { error: 'forbidden' }, NO_STORE);
    return null;
  }

  return user;
}

function handleGetAccess(req, res, url) {
  const user = requireOwner(req, res);
  if (!user) return;

  const guildId = requestedGuild(url, config.guildId);
  if (!guildId) return sendJson(res, 404, { error: 'no_guild' }, NO_STORE);

  return sendJson(res, 200, { guildId, entries: access.listAccess(guildId) }, NO_STORE);
}

function handlePostAccess(req, res, url) {
  const user = requireOwner(req, res);
  if (!user) return;

  const guildId = requestedGuild(url, config.guildId);
  if (!guildId) return sendJson(res, 404, { error: 'no_guild' }, NO_STORE);

  return withJson(req, res, async (body) => {
    const userId = String(body.userId ?? '').trim();
    if (!access.isValidUserId(userId)) return sendJson(res, 400, { error: 'invalid_user' }, NO_STORE);

    if (access.isWebOwner(userId)) return sendJson(res, 400, { error: 'owner' }, NO_STORE);

    if (body.level === null || body.level === undefined) {
      const removed = db.removeWebAccess(guildId, userId);
      logger.info(`[site] Accès retiré (${userId}, ${guildId}) par ${user.username}`);
      return sendJson(res, 200, { guildId, removed, entries: access.listAccess(guildId) }, NO_STORE);
    }

    if (body.level !== 'read' && body.level !== 'write') {
      return sendJson(res, 400, { error: 'invalid_level' }, NO_STORE);
    }

    const saved = db.setWebAccess(guildId, userId, body.level, user.userId);
    logger.info(`[site] Accès ${saved.level} accordé (${userId}, ${guildId}) par ${user.username}`);
    return sendJson(res, 200, { guildId, entry: saved, entries: access.listAccess(guildId) }, NO_STORE);
  });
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

const ACCOUNT_ROUTES = new Set([
  '/api/register',
  '/api/login',
  '/api/logout',
  '/api/session',
  '/api/consent',
  '/api/access'
]);

function createHandler(client = null) {

  const discord = client ?? defaultClient;

  async function dispatch(req, res) {
    let url;
    try {
      url = new URL(req.url, 'http://localhost');
    } catch {
      return send(res, 400, 'Requête invalide.');
    }

    const pathname = url.pathname;

    res.setHeader('Content-Security-Policy', DEFAULT_CSP);
    if (auth.isSecureTransport(req)) {
      res.setHeader('Strict-Transport-Security', 'max-age=15552000');
    }

    if (req.method !== 'CONNECT' && pathname !== '/healthz' && !auth.isSecureTransport(req)) {
      const canonical = canonicalOrigin();
      if (canonical) return redirect(res, canonical + pathname + url.search);
    }

    if (req.method === 'POST' && !originAllowed(req)) {
      return sendJson(res, 403, { error: 'origin' }, NO_STORE);
    }

    if (pathname === '/healthz') {
      const health = healthPayload(discord);
      return sendJson(res, health.ok ? 200 : 503, health);
    }

    if (pathname === '/api/logs') {
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Méthode non autorisée.');
      return handleLogsApi(req, res, url);
    }

    if (pathname === '/api/logs/clear') {
      if (req.method !== 'POST') return sendJson(res, 405, { error: 'Méthode non autorisée.' });
      return handleClearLogs(req, res);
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

    if (pathname.startsWith('/api/') && ACCOUNT_ROUTES.has(pathname) && !auth.accountsAvailable()) {
      return sendJson(res, 503, {
        error: 'Comptes désactivés : renseigne `dashboardToken` dans src/config.local.js.'
      }, NO_STORE);
    }

    if (pathname === '/api/session') {
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Méthode non autorisée.');
      return handleSession(req, res, url, discord);
    }

    if (pathname === '/api/access') {
      if (req.method === 'GET' || req.method === 'HEAD') return handleGetAccess(req, res, url);
      if (req.method === 'POST') return handlePostAccess(req, res, url);
      return sendJson(res, 405, { error: 'Méthode non autorisée.' });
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
  }

  return async function handler(req, res) {
    try {
      return await dispatch(req, res);
    } catch (error) {
      logger.error(`[site] ${req.method} ${req.url} : ${error?.stack || error?.message || error}`);

      if (res.headersSent) {
        res.destroy();
        return undefined;
      }

      return sendJson(res, 500, { error: 'Erreur interne.' }, NO_STORE);
    }
  };
}

function startDashboard(client = null) {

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
    const owners = Array.isArray(config.webOwnerIds) ? config.webOwnerIds.length : 0;
    const mode = config.dashboardToken
      ? 'écriture par jeton, compte staff ou accès nominatif'
      : (defaultClient ? 'écriture par compte staff ou accès nominatif' : 'lecture seule (ni jeton ni compte)');
    logger.info(`[site] Site et API sur http://${host}:${port} — ${mode} — ${owners} propriétaire(s)`);
  });

  return server;
}

module.exports = {
  DEFAULT_PORT,
  LOGIN_MAX_FAILURES,
  LOGIN_MAX_IP_FAILURES,
  LOGIN_WINDOW_MS,
  REGISTER_MAX_PER_IP,
  REGISTER_WINDOW_MS,
  contentSecurityPolicy,
  createHandler,
  clientIp,
  guildAccess,
  healthPayload,
  resetLoginAttempts,
  startDashboard,
  envPort
};
