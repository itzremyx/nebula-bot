const crypto = require('crypto');
const db = require('../utils/database');
const config = require('../config');

/**
 * Comptes et sessions du site.
 *
 * Le site n'a pas d'OAuth Discord : un compte se crée avec un code émis dans
 * Discord par `/site-link`. Ce code prouve l'identité Discord sans qu'aucun
 * secret ne transite par le navigateur, et le compte reste connecté ensuite
 * par un cookie de session signé.
 *
 * Rien de ce qui est stocké ne permet de rejouer une session : la base ne
 * contient que des condensats (scrypt pour les mots de passe, sha256 pour les
 * jetons de session).
 */

const SESSION_COOKIE = 'nebula_session';
const SESSION_MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000; // 180 jours
const LINK_CODE_TTL_MS = Math.max(1, Number(config.linkCodeTtlMinutes) || 10) * 60 * 1000;
const LINK_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sans I, O, 0, 1
const MIN_PASSWORD = 10;
const MAX_PASSWORD = 200;
const USERNAME_RE = /^[A-Za-z0-9._-]{3,32}$/;
const SCRYPT_KEYLEN = 64;

function scrypt(password, salt) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, SCRYPT_KEYLEN, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
}

/**
 * Condensat scrypt d'un mot de passe. Le sel est tiré au hasard et renvoyé à
 * part : c'est lui qui rend deux comptes au même mot de passe différents.
 */
async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const key = await scrypt(password, salt);
  return { hash: key.toString('hex'), salt };
}

/**
 * Vérifie un mot de passe contre le condensat stocké, à temps constant.
 */
async function verifyPassword(password, hash, salt) {
  if (!hash || !salt) return false;
  const key = await scrypt(password, salt);
  const expected = Buffer.from(hash, 'hex');
  if (expected.length !== key.length) return false;
  return crypto.timingSafeEqual(key, expected);
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Code de liaison lisible (8 caractères, sans ambiguïté à l'oral).
 */
function makeLinkCode() {
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += LINK_CODE_ALPHABET[crypto.randomInt(LINK_CODE_ALPHABET.length)];
  }
  return code;
}

/**
 * Émet un code de liaison pour un membre Discord. Le code expire vite et ne
 * sert qu'une fois.
 */
function issueLinkCode(userId) {
  const code = makeLinkCode();
  db.createLinkCode(code, userId, new Date(Date.now() + LINK_CODE_TTL_MS).toISOString());
  return { code, expiresInMs: LINK_CODE_TTL_MS };
}

/**
 * Lit le cookie de session d'une requête HTTP.
 */
function readCookie(req, name) {
  const header = req.headers?.cookie;
  if (!header) return null;

  for (const part of String(header).split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    if (part.slice(0, index).trim() !== name) continue;
    return decodeURIComponent(part.slice(index + 1).trim());
  }
  return null;
}

function sessionCookie(token, maxAgeSeconds = SESSION_MAX_AGE_MS / 1000, secure = config.dashboardSecureCookies) {
  const parts = [
    `${SESSION_COOKIE}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor(maxAgeSeconds)}`
  ];
  // `Secure` dès que la requête arrive en HTTPS (ou si `dashboardSecureCookies`
  // force la main) : en HTTP local, le navigateur refuserait d'enregistrer le
  // cookie, mais une session ne doit jamais voyager en clair.
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

/**
 * Vrai si la requête est réellement arrivée en HTTPS : socket chiffré par TLS,
 * ou proxy qui l'annonce. Un client peut mentir sur `X-Forwarded-Proto` ; le
 * pire qu'il y gagne est un cookie qu'il ne pourra pas renvoyer.
 */
function isSecureTransport(req) {
  if (req?.socket?.encrypted) return true;
  const proto = String(req?.headers?.['x-forwarded-proto'] ?? '').split(',')[0].trim().toLowerCase();
  return proto === 'https';
}

/**
 * Attribut `Secure` à poser sur les cookies : transport HTTPS, ou forçage par
 * `config.dashboardSecureCookies`.
 */
function isSecureRequest(req) {
  return config.dashboardSecureCookies || isSecureTransport(req);
}

function clearSessionCookie(secure = config.dashboardSecureCookies) {
  const parts = [`${SESSION_COOKIE}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

/**
 * Ouvre une session et retourne le jeton à poser en cookie.
 * Le jeton n'existe en clair que le temps de la réponse : la base n'en garde
 * que le condensat.
 */
function openSession(userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_MS).toISOString();
  db.createWebSession(hashToken(token), userId, expiresAt);
  return { token, expiresAt };
}

/**
 * Compte connecté pour cette requête, ou null.
 * Le cookie peut porter `<jeton>.<signature>` : la signature HMAC est vérifiée
 * avant tout accès à la base, pour écarter un jeton forgé sans requête SQL.
 */
function currentUser(req) {
  const raw = readCookie(req, SESSION_COOKIE);
  if (!raw) return null;

  const [token, signature] = raw.split('.');
  if (!token || !signature) return null;
  if (!verifySignature(token, signature)) return null;

  const session = db.getWebSession(hashToken(token));
  if (!session) return null;

  const user = db.getWebUser(session.userId);
  if (!user) return null;

  return { userId: user.userId, username: user.username, expiresAt: session.expiresAt };
}

function signToken(token) {
  const secret = config.sessionSecret || config.dashboardToken;
  if (!secret) return '';
  return crypto.createHmac('sha256', secret).update(token).digest('base64url');
}

function verifySignature(token, signature) {
  const expected = Buffer.from(signToken(token));
  const given = Buffer.from(String(signature));
  if (!expected.length || expected.length !== given.length) return false;
  return crypto.timingSafeEqual(expected, given);
}

/**
 * Vrai si un secret permet de signer les cookies. Sans secret (modèle public
 * non renseigné), les routes de compte répondent 503 au lieu d'ouvrir des
 * sessions que personne ne pourrait vérifier.
 */
function accountsAvailable() {
  return Boolean(config.sessionSecret || config.dashboardToken);
}

/**
 * Cookie complet (jeton + signature) pour une session qu'on vient d'ouvrir.
 */
function sessionCookieFor(userId, secure = config.dashboardSecureCookies) {
  const { token, expiresAt } = openSession(userId);
  return { cookie: sessionCookie(`${token}.${signToken(token)}`, undefined, secure), expiresAt };
}

/**
 * Déconnexion : supprime la session en base et renvoie le cookie d'effacement.
 */
function closeSession(req) {
  const raw = readCookie(req, SESSION_COOKIE);
  if (raw) {
    const [token] = raw.split('.');
    if (token) db.deleteWebSession(hashToken(token));
  }
  return clearSessionCookie(isSecureRequest(req));
}

/**
 * Inscription. Le code de liaison est obligatoire et consommé une seule fois.
 * Forme de retour : { ok: true, cookie } ou { ok: false, error }.
 */
async function register({ username, password, code, secure }) {
  const name = String(username ?? '').trim();
  if (!USERNAME_RE.test(name)) return { ok: false, error: 'username' };
  if (String(password ?? '').length < MIN_PASSWORD) return { ok: false, error: 'password_short' };
  if (String(password ?? '').length > MAX_PASSWORD) return { ok: false, error: 'password_long' };

  const link = db.getLinkCode(String(code ?? '').trim().toUpperCase());
  if (!link) return { ok: false, error: 'code_invalid' };

  const existing = db.getWebUser(link.userId);
  if (existing) return { ok: false, error: 'account_exists' };

  const { hash, salt } = await hashPassword(String(password));
  const created = db.createWebUser({ userId: link.userId, username: name, passwordHash: hash, passwordSalt: salt });
  if (!created) return { ok: false, error: 'username_taken' };

  db.deleteLinkCode(link.code);
  db.touchWebUserLogin(link.userId);
  return { ok: true, ...sessionCookieFor(link.userId, secure), userId: link.userId };
}

/**
 * Connexion par pseudo et mot de passe.
 * Forme de retour : { ok: true, cookie } ou { ok: false, error }.
 */
async function login({ username, password, secure }) {
  const user = db.getWebUser(String(username ?? '').trim());
  // Même réponse pour un compte inconnu et un mot de passe faux : le site ne
  // doit pas servir à énumérer les comptes.
  const valid = user && await verifyPassword(String(password ?? ''), user.passwordHash, user.passwordSalt);
  if (!valid) return { ok: false, error: 'credentials' };

  db.touchWebUserLogin(user.userId);
  return { ok: true, ...sessionCookieFor(user.userId, secure), userId: user.userId };
}

module.exports = {
  SESSION_COOKIE,
  SESSION_MAX_AGE_MS,
  LINK_CODE_TTL_MS,
  MIN_PASSWORD,
  accountsAvailable,
  hashPassword,
  verifyPassword,
  hashToken,
  issueLinkCode,
  readCookie,
  sessionCookie,
  clearSessionCookie,
  isSecureRequest,
  openSession,
  currentUser,
  closeSession,
  isSecureTransport,
  register,
  login
};
