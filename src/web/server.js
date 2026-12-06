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
 *   GET  /api/access    accès nominatifs d'un serveur (propriétaire seul)
 *   POST /api/access    accorde un accès lecture ou écriture (propriétaire seul)
 *   POST /api/access/remove  retire l'accès d'un compte (propriétaire seul)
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

// En-têtes posés sur toute réponse, statiques comprises : sans eux un
// navigateur devine le type d'un fichier et transmet l'URL de la page aux
// sites tiers.
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer'
};

/*
 * Politique de sécurité du contenu.
 *
 * Les pages n'embarquent qu'un script inline (le script de la page) et
 * quelques fichiers du site : tout le reste est refusé. `frame-ancestors 'none'`
 * empêche une page tierce d'afficher le tableau de bord dans une iframe pour y
 * faire cliquer un staff connecté.
 *
 * Le hash du script inline est calculé sur le HTML réellement servi (après
 * `versionAssets`) : il change donc tout seul quand une page change, sans liste
 * à tenir à jour.
 */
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

/**
 * Vrai si l'origine de la requête vient du site lui-même. Une origine absente
 * (curl, jeton de tableau de bord, requête serveur à serveur) est acceptée : le
 * cookie de session est `SameSite=Lax`, il ne part pas avec une requête
 * inter-site.
 */
function originAllowed(req) {
  const origin = req.headers.origin;
  if (!origin) return true;

  const allowed = new Set();
  try {
    const configured = String(config.dashboardUrl || '').trim();
    if (configured) allowed.add(new URL(configured).origin);
  } catch {
    // `dashboardUrl` mal formée : on s'appuie sur l'en-tête `Host`.
  }

  const host = req.headers.host;
  if (host) {
    allowed.add(`http://${host}`);
    allowed.add(`https://${host}`);
  }

  return allowed.has(String(origin));
}

/**
 * Origine publique du site, si elle est en HTTPS. Sert à renvoyer en clair
 * l'accès direct au port du bot vers le proxy.
 */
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
  } catch (error) {
    // 10007 = « Unknown Member » : le compte n'est simplement pas sur ce
    // serveur, cas normal pour un visiteur. Tout le reste (jeton invalide,
    // Discord injoignable, réseau coupé) est un incident : sans trace, un
    // refus d'accès serait indiscernable d'un « pas staff » et le site
    // semblerait perdre les droits de tout le monde sans raison visible.
    if (error?.code === 10_007 || error?.status === 404) return false;

    logger.warn(`[site] Staff de ${guildId} invérifiable pour ${user.userId} : ${error?.message || error}`);
    return false;
  }
}

/**
 * Niveau d'accès du compte connecté sur un serveur : 'none', 'read' ou
 * 'write'. Le jeton de tableau de bord vaut toujours écriture (scripts,
 * tests, opérateur).
 */
async function guildAccess(req, guildId, client) {
  if (hasDashboardToken(req)) return 'write';

  const user = auth.currentUser(req);
  if (!user || !guildId) return 'none';

  const staff = await memberIsStaff(user, guildId, client);
  return access.resolveLevel(user.userId, guildId, { staff });
}

/**
 * Écriture autorisée sur un serveur : jeton de tableau de bord, compte staff
 * du serveur, propriétaire du site ou accès `write` accordé nommément.
 */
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

/*
 * Version des feuilles de style et des scripts du site, ajoutée aux pages sous
 * forme de `?v=…`.
 *
 * Les pages sont servies en `no-cache`, mais le proxy devant le bot réécrit
 * l'en-tête des fichiers statiques : sur le domaine public, `style.css` arrive
 * avec `max-age=14400`, donc une page fraîche peut embarquer une feuille (ou un
 * dictionnaire de traduction) vieux de quatre heures. En changeant l'URL dès que
 * le contenu change, le cache ne peut plus servir l'ancien fichier.
 */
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

/**
 * Ajoute `?v=<contenu>` aux références locales d'une page (`href` comme `src`).
 * Un fichier absent est laissé tel quel : la page se dégrade seule.
 */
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
    // Une page embarque son script inline : la politique doit autoriser son
    // hash, celui du HTML effectivement envoyé.
    if (html !== null) headers['Content-Security-Policy'] = contentSecurityPolicy(html);
    res.writeHead(200, { 'Content-Type': found.type, 'Content-Length': body.length, ...headers });
    res.end(req.method === 'HEAD' ? undefined : body);
  });
}

/**
 * Révision déployée, écrite par l'amorceur de déploiement (`.scout/deploy-index.js`)
 * dans `.deploy-sha` à la racine. Absent (site lancé depuis un clone local) :
 * `null`. Seuls les 7 premiers caractères sont exposés — assez pour comparer
 * avec `git rev-parse --short HEAD`, sans publier d'empreinte complète.
 */
function deployedSha() {
  try {
    const sha = fs.readFileSync(path.join(ROOT, '.deploy-sha'), 'utf8').trim();
    return /^[0-9a-f]{7,40}$/i.test(sha) ? sha.slice(0, 7) : null;
  } catch {
    return null;
  }
}

/**
 * Charge utile de `/healthz`. Public, donc sans détail sensible : juste de quoi
 * savoir si le bot vit et si sa base répond. `bot` dit si le client Discord est
 * connecté (pas seulement si un jeton est configuré).
 */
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

  // Une base muette est un incident : le code HTTP le dit aux sondes, sans
  // empêcher la lecture du détail.
  if (!database) payload.ok = false;
  return payload;
}

function logFile() {
  // Même résolution que src/utils/logger.js : relatif à la racine du projet,
  // absolu accepté tel quel.
  return path.resolve(ROOT, config.logDir || 'logs', 'bot.log');
}

/**
 * Vrai si la requête peut vider le journal : propriétaire du site (session
 * ouverte) ou jeton de tableau de bord, qui vaut déjà écriture partout.
 * Un accès `write` nominatif ne suffit pas : la suppression efface l'historique
 * de tout le monde, pas seulement les réglages d'un serveur.
 */
function canClearLogs(req) {
  if (hasDashboardToken(req)) return true;
  const user = auth.currentUser(req);
  return Boolean(user && access.isWebOwner(user.userId));
}

/**
 * POST /api/logs/clear : vide le journal d'exécution.
 *
 * Le fichier est tronqué sur place plutôt que supprimé : `src/utils/logger.js`
 * l'ouvre en ajout à chaque écriture, un fichier recréé aussitôt ne poserait
 * pas de problème, mais la troncature évite de perdre les droits du fichier.
 */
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

  // La purge elle-même est tracée : le journal repart d'une ligne qui dit qui
  // l'a vidé, et à quel moment.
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
  const level = await guildAccess(req, guildId, client);

  sendJson(res, 200, {
    ...settings,
    access: level,
    canWrite: access.canWrite(level),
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

/*
 * Comptes du site.
 */

// Limiteur de tentatives de connexion. Un mot de passe devinable ne doit pas
// pouvoir être essayé en boucle : on compte les échecs par adresse IP *et* par
// pseudo, sur une fenêtre glissante. Une fois le budget épuisé, même le bon
// mot de passe est refusé — sans cela l'attaquant continuerait d'essayer
// indéfiniment. La fenêtre est courte (15 min) pour que le compte ne reste pas
// verrouillé longtemps.
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
// Un pseudo verrouillé au bout de 5 échecs : c'est lui qu'on vise. L'IP a un
// budget plus large (20) car plusieurs personnes peuvent la partager derrière
// un NAT, et cinq fautes de frappe ne doivent pas bloquer un foyer entier.
const LOGIN_MAX_FAILURES = 5;
const LOGIN_MAX_IP_FAILURES = 20;
// Plafond : au-delà, on purge les clés dont toutes les tentatives sont périmées
// plutôt que de laisser la Map grossir avec des pseudos inventés.
const LOGIN_MAX_KEYS = 5000;
const LOGIN_ATTEMPTS = new Map();

// Création de compte : un code de liaison vaut un scrypt, et c'est le seul
// chemin anonyme qui en déclenche un. Le budget est large (un foyer derrière un
// NAT peut créer plusieurs comptes) mais borné, sur une heure.
const REGISTER_WINDOW_MS = 60 * 60 * 1000;
const REGISTER_MAX_PER_IP = 8;

/**
 * Adresse à compter pour les budgets anonymes.
 *
 * Derrière un proxy, `socket.remoteAddress` est l'adresse du proxy : identique
 * pour tous les visiteurs, donc un seul budget pour la planète. Une seule
 * inscription ratée de trop bloquerait alors la création de comptes pour tout
 * le monde. `config.trustProxy` autorise la lecture des en-têtes qui portent
 * l'adresse réelle.
 *
 * Ordre de confiance décroissante :
 *   1. `CF-Connecting-IP`, posé et écrasé par Cloudflare : non falsifiable
 *      tant que le trafic passe par lui (l'accès direct au port est déjà
 *      renvoyé en 308, donc un client ne peut pas l'inventer) ;
 *   2. le **dernier** saut de `X-Forwarded-For` : chaque proxy ajoute
 *      l'adresse qu'il a vue, donc c'est le dernier ajout qui est le moins
 *      trompeur. Prendre le premier laisserait le client choisir sa clé ;
 *   3. l'adresse du socket, faute de mieux.
 *
 * Sans `trustProxy`, les en-têtes sont ignorés : en écoute directe, n'importe
 * qui pourrait les inventer pour s'offrir un budget neuf à chaque essai.
 */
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

/**
 * Clé de comptage d'une tentative : une par IP, une par pseudo. Le pseudo est
 * normalisé (minuscules, espaces retirés) pour que « Bob » et « bob » ne
 * disposent pas de deux budgets.
 */
function loginKeys(req, username) {
  const name = String(username ?? '').trim().toLowerCase();
  return [`ip:${clientIp(req)}`, name ? `user:${name}` : null].filter(Boolean);
}

function loginLimit(key) {
  if (key.startsWith('register:')) return REGISTER_MAX_PER_IP;
  return key.startsWith('ip:') ? LOGIN_MAX_IP_FAILURES : LOGIN_MAX_FAILURES;
}

/** Fenêtre de comptage associée à une clé. */
function attemptWindow(key) {
  return key.startsWith('register:') ? REGISTER_WINDOW_MS : LOGIN_WINDOW_MS;
}

/** Clé du budget de création de compte : une par adresse IP. */
function registerKeys(req) {
  return [`register:${clientIp(req)}`];
}

/**
 * Vrai si l'une des clés a épuisé son budget. Retourne aussi le délai (ms)
 * avant la prochaine tentative autorisée, pour l'en-tête `Retry-After`.
 */
function loginBlocked(keys, at = Date.now()) {
  let worst = 0;
  for (const key of keys) {
    const window = attemptWindow(key);
    const stamps = (LOGIN_ATTEMPTS.get(key) ?? []).filter(t => at - t < window);
    if (stamps.length < loginLimit(key)) continue;
    // La plus ancienne des tentatives retenues libère la place.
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

/**
 * Vide les compteurs. Appelé par les tests, jamais par le bot.
 */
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

    // Route anonyme : chaque tentative ratée compte, y compris un code inventé.
    // Un compte créé, lui, ne consomme rien.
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

    // Budget épuisé (IP ou pseudo) ? On répond avant même de hacher : inutile
    // de payer un scrypt pour une tentative qu'on refuse.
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

    // Même réponse pour un compte inconnu et un mot de passe faux : rien ne
    // doit dire au visiteur si le pseudo existe.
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

/**
 * État de la session : compte connecté, serveurs connus et consentements
 * document par document. `?guild=` choisit le serveur dont on lit les accords.
 */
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
    // Niveau sur le serveur sélectionné, pour que la page sache quoi montrer
    // avant même de charger les réglages. `owner` autorise la gestion des accès.
    access: level,
    canWrite: access.canWrite(level),
    owner: access.isWebOwner(user.userId)
  }, NO_STORE));
}

/*
 * Gestion des accès au tableau de bord.
 *
 * Réservée aux comptes listés dans `config.webOwnerIds` : accorder un accès
 * en écriture revient à donner le droit de modifier les réglages du serveur.
 * Le jeton de tableau de bord n'est pas accepté ici, pour qu'un jeton égaré ne
 * permette pas de se créer un accès permanent.
 */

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

    // Un propriétaire a déjà l'écriture partout : enregistrer une ligne le
    // rendrait supprimable, alors qu'il suffit d'être dans config.webOwnerIds.
    if (access.isWebOwner(userId)) return sendJson(res, 400, { error: 'owner' }, NO_STORE);

    // `null` retire l'accès, ce qui évite une route supplémentaire côté page.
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

const ACCOUNT_ROUTES = new Set([
  '/api/register',
  '/api/login',
  '/api/logout',
  '/api/session',
  '/api/consent',
  '/api/access'
]);

function createHandler(client = null) {
  // Le client Discord permet d'autoriser un compte connecté membre du staff
  // du serveur visé. `startDashboard` le transmet ; les tests peuvent passer
  // un faux client.
  const discord = client ?? defaultClient;

  async function dispatch(req, res) {
    let url;
    try {
      url = new URL(req.url, 'http://localhost');
    } catch {
      return send(res, 400, 'Requête invalide.');
    }

    const pathname = url.pathname;

    // En-têtes valables pour toutes les réponses. Les pages remplacent la
    // politique du contenu par une version qui autorise leur script inline.
    res.setHeader('Content-Security-Policy', DEFAULT_CSP);
    if (auth.isSecureTransport(req)) {
      res.setHeader('Strict-Transport-Security', 'max-age=15552000');
    }

    // Accès direct en clair au port du bot : dès qu'une URL publique HTTPS est
    // configurée, on y renvoie. `/healthz` reste joignable en HTTP pour que le
    // script de déploiement puisse lire la révision servie.
    if (req.method !== 'CONNECT' && pathname !== '/healthz' && !auth.isSecureTransport(req)) {
      const canonical = canonicalOrigin();
      if (canonical) return redirect(res, canonical + pathname + url.search);
    }

    // Une écriture venue d'une origine tierce est refusée : le navigateur n'en
    // enverrait pas sans une page hostile, et le cookie de session ne doit pas
    // servir de laissez-passer à un formulaire distant.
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

    // Les routes de compte ont besoin d'un secret de signature : sans lui, les
    // sessions ouvertes ne pourraient jamais être vérifiées.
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

  /**
   * Filet du routeur : une exception dans une route ne doit jamais remonter au
   * processus. `src/utils/process.js` traite un `uncaughtException` comme fatal
   * et arrête le bot — donc une base momentanément verrouillée pendant une
   * requête couperait aussi Discord. On répond 500 et on garde la trace.
   *
   * Les en-têtes peuvent déjà être partis (réponse en cours d'écriture) : dans
   * ce cas on ne peut plus rien annoncer au client, on coupe la connexion.
   */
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
