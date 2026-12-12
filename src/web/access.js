const config = require('../config');
const db = require('../utils/database');

const LEVELS = ['none', 'read', 'write'];

function isWebOwner(userId) {
  if (!userId) return false;
  const owners = Array.isArray(config.webOwnerIds) ? config.webOwnerIds : [];
  return owners.some((id) => String(id) === String(userId));
}

function storedLevel(userId, guildId) {
  if (!userId || !guildId) return 'none';
  const access = db.getWebAccess(guildId, userId);
  return access && LEVELS.includes(access.level) ? access.level : 'none';
}

function resolveLevel(userId, guildId, { staff = false } = {}) {
  if (!userId) return 'none';
  if (isWebOwner(userId)) return 'write';
  if (staff) return 'write';

  return storedLevel(userId, guildId);
}

function canWrite(level) {
  return level === 'write';
}

function canRead(level) {
  return level === 'read' || level === 'write';
}

function listAccess(guildId) {
  const rows = db.listWebAccess(guildId).map((row) => ({ ...row, owner: isWebOwner(row.userId) }));

  const known = new Set(rows.map((row) => String(row.userId)));
  const owners = (Array.isArray(config.webOwnerIds) ? config.webOwnerIds : [])
    .filter((id) => !known.has(String(id)))
    .map((id) => ({
      userId: String(id),
      level: 'write',
      grantedBy: null,
      grantedAt: null,
      owner: true
    }));

  return [...owners, ...rows];
}

function isValidUserId(value) {
  return /^\d{17,20}$/.test(String(value ?? '').trim());
}

module.exports = {
  LEVELS,
  isWebOwner,
  storedLevel,
  resolveLevel,
  canWrite,
  canRead,
  listAccess,
  isValidUserId
};
