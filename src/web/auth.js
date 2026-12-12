const crypto = require('crypto');
const db = require('../utils/database');
const config = require('../config');

const SESSION_COOKIE = 'nebula_session';
const SESSION_MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000;
const LINK_CODE_TTL_MS = Math.max(1, Number(config.linkCodeTtlMinutes) || 10) * 60 * 1000;
const LINK_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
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

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const key = await scrypt(password, salt);
  return { hash: key.toString('hex'), salt };
}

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

function makeLinkCode() {
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += LINK_CODE_ALPHABET[crypto.randomInt(LINK_CODE_ALPHABET.length)];
  }
  return code;
}

function issueLinkCode(userId) {
  const code = makeLinkCode();
  db.createLinkCode(code, userId, new Date(Date.now() + LINK_CODE_TTL_MS).toISOString());
  return { code, expiresInMs: LINK_CODE_TTL_MS };
}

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

  if (secure) parts.push('Secure');
  return parts.join('; ');
}

function isSecureTransport(req) {
  if (req?.socket?.encrypted) return true;
  const proto = String(req?.headers?.['x-forwarded-proto'] ?? '').split(',')[0].trim().toLowerCase();
  return proto === 'https';
}

function isSecureRequest(req) {
  return config.dashboardSecureCookies || isSecureTransport(req);
}

function clearSessionCookie(secure = config.dashboardSecureCookies) {
  const parts = [`${SESSION_COOKIE}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

function openSession(userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_MS).toISOString();
  db.createWebSession(hashToken(token), userId, expiresAt);
  return { token, expiresAt };
}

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

function accountsAvailable() {
  return Boolean(config.sessionSecret || config.dashboardToken);
}

function sessionCookieFor(userId, secure = config.dashboardSecureCookies) {
  const { token, expiresAt } = openSession(userId);
  return { cookie: sessionCookie(`${token}.${signToken(token)}`, undefined, secure), expiresAt };
}

function closeSession(req) {
  const raw = readCookie(req, SESSION_COOKIE);
  if (raw) {
    const [token] = raw.split('.');
    if (token) db.deleteWebSession(hashToken(token));
  }
  return clearSessionCookie(isSecureRequest(req));
}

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

async function login({ username, password, secure }) {
  const user = db.getWebUser(String(username ?? '').trim());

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
