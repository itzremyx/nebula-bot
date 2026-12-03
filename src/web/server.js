/**
 * Petit serveur HTTP du bot : sert le site de vérification (dossier `site/`)
 * et expose deux routes de données.
 *
 *   GET  /api/logs    journaux d'exécution, au format attendu par la page
 *   GET  /api/levels  réglages XP effectifs
 *   POST /api/levels  enregistre les réglages (jeton requis)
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
  '/levels': 'levels.html'
};

const MAX_BODY_BYTES = 32 * 1024;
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

function sendJson(res, status, payload) {
  send(res, status, JSON.stringify(payload), 'application/json; charset=utf-8');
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

function handleGetLevels(res) {
  const settings = getLevelSettings(config.guildId);
  sendJson(res, 200, {
    ...settings,
    canWrite: Boolean(config.dashboardToken),
    guildId: config.guildId || null
  });
}

async function handlePostLevels(req, res) {
  if (!config.dashboardToken) {
    return sendJson(res, 503, {
      error: "Enregistrement désactivé : `dashboardToken` est vide dans src/config.js."
    });
  }

  if (!tokenMatches(config.dashboardToken, bearer(req))) {
    return sendJson(res, 401, { error: 'Jeton manquant ou invalide.' });
  }

  let body;
  try {
    body = await readBody(req);
  } catch (error) {
    return sendJson(res, error.status || 400, { error: error.message });
  }

  let input;
  try {
    input = JSON.parse(body || '{}');
  } catch {
    return sendJson(res, 400, { error: 'JSON invalide.' });
  }

  const checked = validateLevelSettings(input);
  if (!checked.ok) return sendJson(res, 400, { error: checked.error });

  const saved = applyLevelSettings(config.guildId, checked.settings);
  logger.info(`[site] Réglages XP enregistrés : ${saved.cooldownMs} ms, ${saved.roles.length} palier(s)`);

  sendJson(res, 200, saved);
}

function createHandler() {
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
      if (req.method === 'GET' || req.method === 'HEAD') return handleGetLevels(res);
      if (req.method === 'POST') return handlePostLevels(req, res);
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
function startDashboard() {
  if (config.dashboardEnabled === false) {
    logger.info('[site] Désactivé (dashboardEnabled = false).');
    return null;
  }

  const port = envPort();
  const host = config.dashboardHost || '0.0.0.0';

  let server;
  try {
    server = http.createServer(createHandler());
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
    const mode = config.dashboardToken ? 'écriture protégée par jeton' : 'lecture seule (dashboardToken vide)';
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
