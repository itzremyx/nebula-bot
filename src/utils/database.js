const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const config = require('../config');
const { levelFromXp } = require('./levels');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.resolve(__dirname, '..', '..', config.dbPath || 'data/nebula.sqlite');
const DB_DIR = path.dirname(DB_PATH);
if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}

const db = new DatabaseSync(DB_PATH);

db.exec(`CREATE TABLE IF NOT EXISTS guild_settings (
  guild_id TEXT NOT NULL,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (guild_id, key)
)`);

db.exec(`CREATE TABLE IF NOT EXISTS warns (
  id TEXT PRIMARY KEY,
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  moderator_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  channel_id TEXT
)`);

db.exec(`CREATE TABLE IF NOT EXISTS tickets (
  channel_id TEXT PRIMARY KEY,
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  category TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL
)`);

db.exec(`CREATE TABLE IF NOT EXISTS ticket_messages (
  message_id TEXT PRIMARY KEY,
  channel_id TEXT NOT NULL,
  user_id TEXT NOT NULL
)`);

db.exec(`CREATE TABLE IF NOT EXISTS mod_actions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL,
  moderator_id TEXT NOT NULL,
  action_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  reason TEXT,
  created_at TEXT NOT NULL
)`);

db.exec(`CREATE TABLE IF NOT EXISTS suggestions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  message_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  content TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL
)`);

db.exec(`CREATE TABLE IF NOT EXISTS suggestion_votes (
  message_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  vote TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (message_id, user_id)
)`);

db.exec(`CREATE TABLE IF NOT EXISTS xp_message_cooldowns (
  user_id TEXT NOT NULL,
  guild_id TEXT NOT NULL,
  last_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, guild_id)
)`);

db.exec(`CREATE TABLE IF NOT EXISTS xp_adjustments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL,
  moderator_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  delta INTEGER NOT NULL,
  xp_before INTEGER NOT NULL,
  xp_after INTEGER NOT NULL,
  created_at TEXT NOT NULL
)`);

db.exec(`CREATE TABLE IF NOT EXISTS command_cooldowns (
  user_id TEXT NOT NULL,
  guild_id TEXT NOT NULL,
  command TEXT NOT NULL,
  last_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, guild_id, command)
)`);

db.exec(`CREATE TABLE IF NOT EXISTS web_users (
  user_id TEXT PRIMARY KEY,
  username TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_login_at TEXT
)`);

db.exec(`CREATE TABLE IF NOT EXISTS web_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
)`);

db.exec(`CREATE TABLE IF NOT EXISTS web_link_codes (
  code TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
)`);

db.exec(`CREATE TABLE IF NOT EXISTS web_access (
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  level TEXT NOT NULL,
  granted_by TEXT,
  granted_at TEXT NOT NULL,
  PRIMARY KEY (guild_id, user_id)
)`);

db.exec(`CREATE TABLE IF NOT EXISTS consents (
  user_id TEXT NOT NULL,
  guild_id TEXT NOT NULL,
  document TEXT NOT NULL,
  version TEXT NOT NULL,
  accepted_at TEXT NOT NULL,
  PRIMARY KEY (user_id, guild_id, document)
)`);

db.exec(`CREATE TABLE IF NOT EXISTS guilds (
  guild_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  seen_at TEXT NOT NULL
)`);

db.exec(`CREATE TABLE IF NOT EXISTS auto_roles (
  guild_id TEXT NOT NULL,
  role_id TEXT NOT NULL,
  PRIMARY KEY (guild_id, role_id)
)`);

db.exec(`CREATE TABLE IF NOT EXISTS xp (
  user_id TEXT NOT NULL,
  guild_id TEXT NOT NULL,
  xp INTEGER NOT NULL DEFAULT 0,
  level INTEGER NOT NULL DEFAULT 1,
  last_message TEXT NOT NULL,
  PRIMARY KEY (user_id, guild_id)
)`);

db.exec(`CREATE TABLE IF NOT EXISTS guild_features (
  guild_id TEXT NOT NULL,
  feature TEXT NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (guild_id, feature)
)`);

db.exec(`CREATE TABLE IF NOT EXISTS links (
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  mc_name TEXT NOT NULL,
  mc_uuid TEXT,
  verified INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  linked_at TEXT NOT NULL,
  PRIMARY KEY (guild_id, user_id)
)`);

for (const [column, ddl] of [
  ['verified', `ALTER TABLE links ADD COLUMN verified INTEGER NOT NULL DEFAULT 0`],
  ['status', `ALTER TABLE links ADD COLUMN status TEXT NOT NULL DEFAULT 'pending'`]
]) {
  const exists = db.prepare(`PRAGMA table_info(links)`).all().some(c => c.name === column);
  if (!exists) {
    db.exec(ddl);

    if (column === 'status') {
      db.exec(`UPDATE links SET status = CASE WHEN verified = 1 THEN 'verified' ELSE 'linked' END`);
    }
  }
}

for (const [column, ddl] of [
  ['reason', `ALTER TABLE mod_actions ADD COLUMN reason TEXT`]
]) {
  const exists = db.prepare(`PRAGMA table_info(mod_actions)`).all().some(c => c.name === column);
  if (!exists) db.exec(ddl);
}

for (const [column, ddl] of [
  ['alerted_at', `ALTER TABLE suggestions ADD COLUMN alerted_at TEXT`]
]) {
  const exists = db.prepare(`PRAGMA table_info(suggestions)`).all().some(c => c.name === column);
  if (!exists) db.exec(ddl);
}

db.exec(`CREATE INDEX IF NOT EXISTS idx_mod_actions_guild ON mod_actions (guild_id, created_at)`);
db.exec(`CREATE INDEX IF NOT EXISTS idx_warns_user ON warns (guild_id, user_id)`);
db.exec(`CREATE INDEX IF NOT EXISTS idx_xp_guild ON xp (guild_id, xp DESC)`);
db.exec(`CREATE INDEX IF NOT EXISTS idx_tickets_user ON tickets (guild_id, user_id, status)`);
db.exec(`CREATE INDEX IF NOT EXISTS idx_suggestion_votes_message ON suggestion_votes (message_id)`);
db.exec(`CREATE INDEX IF NOT EXISTS idx_xp_adjustments_target ON xp_adjustments (guild_id, target_id, created_at)`);
db.exec(`CREATE INDEX IF NOT EXISTS idx_web_sessions_user ON web_sessions (user_id, expires_at)`);
db.exec(`CREATE INDEX IF NOT EXISTS idx_consents_guild ON consents (guild_id, user_id)`);
db.exec(`CREATE INDEX IF NOT EXISTS idx_web_access_guild ON web_access (guild_id, level)`);

const now = () => new Date().toISOString();

function mapLink(row) {
  return {
    userId: row.user_id,
    mcName: row.mc_name,
    mcUuid: row.mc_uuid,
    verified: Number(row.verified) === 1,
    status: row.status ?? 'linked',
    linkedAt: row.linked_at
  };
}

function mapWebAccess(row) {
  return {
    userId: row.user_id,
    level: row.level,
    grantedBy: row.granted_by ?? null,
    grantedAt: row.granted_at
  };
}

function mapModAction(row) {
  return {
    id: row.id,
    guildId: row.guild_id,
    moderatorId: row.moderator_id,
    actionType: row.action_type,
    targetId: row.target_id,
    reason: row.reason ?? null,
    createdAt: row.created_at
  };
}

function getLinksByMCName(guildId, mcName) {
  const wanted = String(mcName ?? '').toLowerCase();
  return db.prepare(`SELECT * FROM links WHERE guild_id = ?`).all(guildId)
    .filter(row => row.mc_name.toLowerCase() === wanted)
    .map(mapLink);
}

function getGuildSetting(guildId, key) {
  const row = db.prepare(`SELECT value FROM guild_settings WHERE guild_id = ? AND key = ?`).get(guildId, key);
  return row ? row.value : null;
}

function setGuildSetting(guildId, key, value) {
  db.prepare(
    `INSERT OR REPLACE INTO guild_settings (guild_id, key, value) VALUES (?, ?, ?)`
  ).run(guildId, key, value);
}

function getSuggestionVotes(messageId, userId = null) {
  const rows = db.prepare(
    `SELECT user_id, vote FROM suggestion_votes WHERE message_id = ?`
  ).all(messageId);

  return {
    up: rows.filter(row => row.vote === 'up').length,
    down: rows.filter(row => row.vote === 'down').length,
    mine: userId ? (rows.find(row => row.user_id === userId)?.vote ?? null) : null
  };
}

function setSuggestionVote(messageId, userId, vote) {
  if (vote !== 'up' && vote !== 'down') throw new Error(`Vote inconnu : ${vote}`);

  const existing = db.prepare(
    `SELECT vote FROM suggestion_votes WHERE message_id = ? AND user_id = ?`
  ).get(messageId, userId);

  if (existing?.vote === vote) {
    db.prepare(`DELETE FROM suggestion_votes WHERE message_id = ? AND user_id = ?`).run(messageId, userId);
  } else {
    db.prepare(
      `INSERT OR REPLACE INTO suggestion_votes (message_id, user_id, vote, created_at) VALUES (?, ?, ?, ?)`
    ).run(messageId, userId, vote, now());
  }

  return getSuggestionVotes(messageId, userId);
}

function getXP(userId, guildId) {
  const row = db.prepare(`SELECT xp, level FROM xp WHERE user_id = ? AND guild_id = ?`).get(userId, guildId);
  return row ? { xp: row.xp, level: row.level } : { xp: 0, level: 1 };
}

function getLastXPAt(userId, guildId) {
  const row = db.prepare(`SELECT last_message FROM xp WHERE user_id = ? AND guild_id = ?`).get(userId, guildId);
  return row ? row.last_message : null;
}

function setXP(userId, guildId, xpAmount) {
  const before = getXP(userId, guildId);
  const xp = Math.max(0, Math.floor(Number(xpAmount) || 0));
  const level = levelFromXp(xp);

  db.prepare(
    `INSERT INTO xp (user_id, guild_id, xp, level, last_message) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id, guild_id) DO UPDATE SET xp = excluded.xp, level = excluded.level`
  ).run(userId, guildId, xp, level, now());

  return { before, after: { xp, level } };
}

function getMessageCooldown(userId, guildId) {
  const row = db.prepare(
    `SELECT last_at FROM xp_message_cooldowns WHERE user_id = ? AND guild_id = ?`
  ).get(userId, guildId);
  return row ? Number(row.last_at) : null;
}

function setMessageCooldown(userId, guildId, at = Date.now()) {
  db.prepare(
    `INSERT OR REPLACE INTO xp_message_cooldowns (user_id, guild_id, last_at) VALUES (?, ?, ?)`
  ).run(userId, guildId, at);
}

function resetXP(userId, guildId) {
  return setXP(userId, guildId, 0).before;
}

function takeCommandCooldown(userId, guildId, command, cooldownMs, at = Date.now()) {
  if (!(cooldownMs > 0)) return { allowed: true, last: null };

  const row = db.prepare(
    `SELECT last_at FROM command_cooldowns WHERE user_id = ? AND guild_id = ? AND command = ?`
  ).get(userId, guildId, command);

  const last = row ? Number(row.last_at) : null;
  if (last !== null && at - last < cooldownMs) return { allowed: false, last, retryInMs: cooldownMs - (at - last) };

  db.prepare(
    `INSERT OR REPLACE INTO command_cooldowns (user_id, guild_id, command, last_at) VALUES (?, ?, ?, ?)`
  ).run(userId, guildId, command, at);

  return { allowed: true, last };
}

module.exports = {
  db,

  save() {},

  close() {
    try {
      db.close();
    } catch {

    }
  },

  addWarn(guildId, userId, warn) {
    db.prepare(
      `INSERT INTO warns (id, guild_id, user_id, moderator_id, reason, timestamp, channel_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(warn.id, guildId, userId, warn.moderatorId, warn.reason, warn.timestamp, warn.channelId ?? null);
  },

  getWarns(guildId, userId) {
    return db.prepare(
      `SELECT id, moderator_id, reason, timestamp, channel_id
       FROM warns WHERE guild_id = ? AND user_id = ? ORDER BY timestamp`
    ).all(guildId, userId).map(row => ({
      id: row.id,
      moderatorId: row.moderator_id,
      reason: row.reason,
      timestamp: row.timestamp,
      channelId: row.channel_id
    }));
  },

  clearWarns(guildId, userId) {
    const result = db.prepare(`DELETE FROM warns WHERE guild_id = ? AND user_id = ?`).run(guildId, userId);
    return Number(result.changes);
  },

  getGuildSetting,

  setGuildSetting,

  createTicket(channelId, guildId, userId, category) {
    db.prepare(
      `INSERT OR REPLACE INTO tickets (channel_id, guild_id, user_id, category, status, created_at)
       VALUES (?, ?, ?, ?, 'open', ?)`
    ).run(channelId, guildId, userId, category, now());
  },

  getTicket(channelId) {
    const row = db.prepare(`SELECT * FROM tickets WHERE channel_id = ?`).get(channelId);
    return row ? {
      channelId: row.channel_id,
      guildId: row.guild_id,
      userId: row.user_id,
      category: row.category,
      status: row.status,
      createdAt: row.created_at
    } : null;
  },

  closeTicket(channelId) {
    db.prepare(`UPDATE tickets SET status = 'closed' WHERE channel_id = ?`).run(channelId);
  },

  getOpenTickets(guildId, userId) {
    return db.prepare(
      `SELECT channel_id, category, created_at FROM tickets
       WHERE guild_id = ? AND user_id = ? AND status = 'open'`
    ).all(guildId, userId).map(row => ({
      channelId: row.channel_id,
      category: row.category,
      createdAt: row.created_at
    }));
  },

  getWelcomeChannel(guildId) {
    return getGuildSetting(guildId, 'welcome_channel_id');
  },

  setWelcomeChannel(guildId, channelId) {
    setGuildSetting(guildId, 'welcome_channel_id', channelId);
  },

  getWelcomeMessage(guildId) {
    return getGuildSetting(guildId, 'welcome_message_id');
  },

  setWelcomeMessage(guildId, messageId) {
    setGuildSetting(guildId, 'welcome_message_id', messageId);
  },

  takeCommandCooldown,

  recordXPAdjustment(guildId, { moderatorId, targetId, kind, xpBefore, xpAfter }) {
    db.prepare(
      `INSERT INTO xp_adjustments
         (guild_id, moderator_id, target_id, kind, delta, xp_before, xp_after, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      guildId,
      moderatorId,
      targetId,
      kind,
      Number(xpAfter) - Number(xpBefore),
      Number(xpBefore),
      Number(xpAfter),
      now()
    );
  },

  getXPAdjustments(guildId, targetId, limit = 10) {
    return db.prepare(
      `SELECT moderator_id, kind, delta, xp_before, xp_after, created_at
       FROM xp_adjustments WHERE guild_id = ? AND target_id = ?
       ORDER BY id DESC LIMIT ?`
    ).all(guildId, targetId, limit).map(row => ({
      moderatorId: row.moderator_id,
      kind: row.kind,
      delta: row.delta,
      xpBefore: row.xp_before,
      xpAfter: row.xp_after,
      createdAt: row.created_at
    }));
  },

  markSuggestionAlerted(messageId) {
    const result = db.prepare(
      `UPDATE suggestions SET alerted_at = ? WHERE message_id = ? AND alerted_at IS NULL`
    ).run(now(), messageId);
    return Number(result.changes) > 0;
  },

  recordModAction(guildId, moderatorId, actionType, targetId, reason = null) {
    const result = db.prepare(
      `INSERT INTO mod_actions (guild_id, moderator_id, action_type, target_id, reason, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(guildId, moderatorId, actionType, targetId, reason ? String(reason) : null, now());
    return Number(result.lastInsertRowid);
  },

  getModAction(guildId, id) {
    const row = db.prepare(
      `SELECT id, guild_id, moderator_id, action_type, target_id, reason, created_at
       FROM mod_actions WHERE guild_id = ? AND id = ?`
    ).get(guildId, Number(id));
    return row ? mapModAction(row) : null;
  },

  getModActionsFor(guildId, targetId, limit = 5) {
    return db.prepare(
      `SELECT id, guild_id, moderator_id, action_type, target_id, reason, created_at
       FROM mod_actions WHERE guild_id = ? AND target_id = ?
       ORDER BY id DESC LIMIT ?`
    ).all(guildId, targetId, Number(limit)).map(mapModAction);
  },

  getModStats(guildId, moderatorId = null, days = 30) {
    let sql = `SELECT moderator_id, action_type, COUNT(*) AS count
               FROM mod_actions
               WHERE guild_id = ? AND julianday(created_at) >= julianday('now', ?)`;
    const params = [guildId, `-${days} days`];

    if (moderatorId) {
      sql += ` AND moderator_id = ?`;
      params.push(moderatorId);
    }

    sql += ` GROUP BY moderator_id, action_type`;

    const stats = {};
    for (const row of db.prepare(sql).all(...params)) {
      if (!stats[row.moderator_id]) stats[row.moderator_id] = {};
      stats[row.moderator_id][row.action_type] = row.count;
    }
    return stats;
  },

  createSuggestion(guildId, channelId, messageId, userId, content) {
    db.prepare(
      `INSERT INTO suggestions (guild_id, channel_id, message_id, user_id, content, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'pending', ?)`
    ).run(guildId, channelId, messageId, userId, content, now());
  },

  updateSuggestionStatus(messageId, status) {
    db.prepare(`UPDATE suggestions SET status = ? WHERE message_id = ?`).run(status, messageId);
  },

  getSuggestion(messageId) {
    const row = db.prepare(
      `SELECT guild_id, channel_id, user_id, content, status FROM suggestions WHERE message_id = ?`
    ).get(messageId);
    if (!row) return null;

    return {
      guildId: row.guild_id,
      channelId: row.channel_id,
      userId: row.user_id,
      content: row.content,
      status: row.status
    };
  },

  setSuggestionVote,

  getSuggestionVotes,

  toggleAutoRole(guildId, roleId) {
    const existing = db.prepare(`SELECT 1 AS found FROM auto_roles WHERE guild_id = ? AND role_id = ?`).get(guildId, roleId);
    if (existing) {
      db.prepare(`DELETE FROM auto_roles WHERE guild_id = ? AND role_id = ?`).run(guildId, roleId);
      return false;
    }
    db.prepare(`INSERT INTO auto_roles (guild_id, role_id) VALUES (?, ?)`).run(guildId, roleId);
    return true;
  },

  getAutoRoles(guildId) {
    return db.prepare(`SELECT role_id FROM auto_roles WHERE guild_id = ?`).all(guildId).map(r => r.role_id);
  },

  addXP(userId, guildId, xpAmount) {
    const row = db.prepare(`SELECT xp, level FROM xp WHERE user_id = ? AND guild_id = ?`).get(userId, guildId);
    const currentXP = Math.max(0, (row ? row.xp : 0) + xpAmount);
    const currentLevel = row ? row.level : 1;
    const newLevel = levelFromXp(currentXP);

    if (row) {
      db.prepare(`UPDATE xp SET xp = ?, level = ?, last_message = ? WHERE user_id = ? AND guild_id = ?`)
        .run(currentXP, newLevel, now(), userId, guildId);
    } else {
      db.prepare(`INSERT INTO xp (user_id, guild_id, xp, level, last_message) VALUES (?, ?, ?, ?, ?)`)
        .run(userId, guildId, currentXP, newLevel, now());
    }

    return { xp: currentXP, level: newLevel, leveledUp: newLevel > currentLevel };
  },

  getXP,

  getLastXPAt,

  setXP,

  resetXP,

  getMessageCooldown,

  setMessageCooldown,

  getTopXP(guildId, limit = 10) {
    return db.prepare(
      `SELECT user_id, xp, level FROM xp
       WHERE guild_id = ? AND xp > 0
       ORDER BY xp DESC LIMIT ?`
    ).all(guildId, limit).map(row => ({
      userId: row.user_id,
      xp: row.xp,
      level: row.level
    }));
  },

  getXPRank(guildId, userId) {
    const row = db.prepare(
      `SELECT COUNT(*) AS higher FROM xp
       WHERE guild_id = ? AND xp > COALESCE((SELECT xp FROM xp WHERE user_id = ? AND guild_id = ?), 0)`
    ).get(guildId, userId, guildId);
    return Number(row.higher) + 1;
  },

  linkAccount(guildId, userId, mcName, mcUuid, { verified = false, status = 'pending' } = {}) {
    db.prepare(
      `INSERT OR REPLACE INTO links (guild_id, user_id, mc_name, mc_uuid, verified, status, linked_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(guildId, userId, mcName, mcUuid ?? null, verified ? 1 : 0, status, now());
  },

  approveLink(guildId, userId) {
    const result = db.prepare(
      `UPDATE links SET status = 'verified' WHERE guild_id = ? AND user_id = ? AND status = 'pending'`
    ).run(guildId, userId);
    return Number(result.changes) > 0;
  },

  demoteOtherClaims(guildId, mcName, keepUserId) {
    const demoted = [];
    for (const link of getLinksByMCName(guildId, mcName)) {
      if (link.userId === keepUserId || link.status !== 'verified') continue;
      db.prepare(`UPDATE links SET status = 'linked' WHERE guild_id = ? AND user_id = ?`)
        .run(guildId, link.userId);
      demoted.push(link.userId);
    }
    return demoted;
  },

  rejectLink(guildId, userId) {
    const result = db.prepare(
      `DELETE FROM links WHERE guild_id = ? AND user_id = ? AND status = 'pending'`
    ).run(guildId, userId);
    return Number(result.changes) > 0;
  },

  getPendingLinks(guildId) {
    return db.prepare(
      `SELECT * FROM links WHERE guild_id = ? AND status = 'pending' ORDER BY linked_at`
    ).all(guildId).map(row => ({
      userId: row.user_id,
      mcName: row.mc_name,
      mcUuid: row.mc_uuid,
      verified: Number(row.verified) === 1,
      status: row.status,
      linkedAt: row.linked_at
    }));
  },

  unlinkAccount(guildId, userId) {
    const result = db.prepare(`DELETE FROM links WHERE guild_id = ? AND user_id = ?`).run(guildId, userId);
    return Number(result.changes) > 0;
  },

  getLink(guildId, userId) {
    const row = db.prepare(`SELECT * FROM links WHERE guild_id = ? AND user_id = ?`).get(guildId, userId);
    return row ? mapLink(row) : null;
  },

  getLinkByMCName(guildId, mcName) {
    const rows = getLinksByMCName(guildId, mcName);
    if (!rows.length) return null;

    return rows.find(r => r.status === 'verified')
      ?? rows.find(r => r.status === 'linked')
      ?? rows.find(r => r.status === 'pending')
      ?? rows[0];
  },

  getClaimedLinkByMCName(guildId, mcName) {
    const rows = getLinksByMCName(guildId, mcName);
    return rows.find(r => r.status === 'verified')
      ?? rows.find(r => r.status === 'linked')
      ?? null;
  },

  getLinksByMCName,

  hasPendingLink(guildId, mcName, userId) {
    return getLinksByMCName(guildId, mcName)
      .some(row => row.userId === userId && row.status === 'pending');
  },

  setGuildFeature(guildId, feature, value) {
    db.prepare(
      `INSERT OR REPLACE INTO guild_features (guild_id, feature, value) VALUES (?, ?, ?)`
    ).run(guildId, feature, String(value));
  },

  getGuildFeature(guildId, feature) {
    const row = db.prepare(`SELECT value FROM guild_features WHERE guild_id = ? AND feature = ?`).get(guildId, feature);
    return row ? row.value : null;
  },

  createWebUser({ userId, username, passwordHash, passwordSalt }) {
    const taken = db.prepare(`SELECT 1 AS found FROM web_users WHERE username = ?`).get(username);
    if (taken) return false;

    db.prepare(
      `INSERT OR REPLACE INTO web_users (user_id, username, password_hash, password_salt, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(userId, username, passwordHash, passwordSalt, now());

    return true;
  },

  getWebUser(identifier) {
    const row = db.prepare(
      `SELECT * FROM web_users WHERE user_id = ? OR username = ?`
    ).get(identifier, identifier);
    if (!row) return null;

    return {
      userId: row.user_id,
      username: row.username,
      passwordHash: row.password_hash,
      passwordSalt: row.password_salt,
      createdAt: row.created_at,
      lastLoginAt: row.last_login_at
    };
  },

  touchWebUserLogin(userId) {
    db.prepare(`UPDATE web_users SET last_login_at = ? WHERE user_id = ?`).run(now(), userId);
  },

  createWebSession(tokenHash, userId, expiresAt) {
    const stamp = now();
    db.prepare(
      `INSERT INTO web_sessions (token_hash, user_id, created_at, last_seen_at, expires_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(tokenHash, userId, stamp, stamp, expiresAt);
  },

  getWebSession(tokenHash, at = Date.now()) {
    const row = db.prepare(`SELECT * FROM web_sessions WHERE token_hash = ?`).get(tokenHash);
    if (!row) return null;
    if (Date.parse(row.expires_at) <= at) {
      db.prepare(`DELETE FROM web_sessions WHERE token_hash = ?`).run(tokenHash);
      return null;
    }

    db.prepare(`UPDATE web_sessions SET last_seen_at = ? WHERE token_hash = ?`).run(now(), tokenHash);
    return { userId: row.user_id, createdAt: row.created_at, expiresAt: row.expires_at };
  },

  deleteWebSession(tokenHash) {
    const result = db.prepare(`DELETE FROM web_sessions WHERE token_hash = ?`).run(tokenHash);
    return Number(result.changes) > 0;
  },

  pruneWebSessions(at = Date.now()) {
    const result = db.prepare(`DELETE FROM web_sessions WHERE expires_at <= ?`).run(new Date(at).toISOString());
    return Number(result.changes);
  },

  pruneCooldowns(olderThanMs = 7 * 24 * 60 * 60 * 1000, at = Date.now()) {
    const cutoff = at - olderThanMs;
    const commands = Number(
      db.prepare(`DELETE FROM command_cooldowns WHERE last_at < ?`).run(cutoff).changes
    );
    const messages = Number(
      db.prepare(`DELETE FROM xp_message_cooldowns WHERE last_at < ?`).run(cutoff).changes
    );
    return { commands, messages };
  },

  createLinkCode(code, userId, expiresAt) {
    db.prepare(
      `INSERT OR REPLACE INTO web_link_codes (code, user_id, created_at, expires_at)
       VALUES (?, ?, ?, ?)`
    ).run(code, userId, now(), expiresAt);
  },

  getLinkCode(code, at = Date.now()) {
    const row = db.prepare(`SELECT * FROM web_link_codes WHERE code = ?`).get(String(code).toUpperCase());
    if (!row) return null;
    if (Date.parse(row.expires_at) <= at) return null;
    return { code: row.code, userId: row.user_id, expiresAt: row.expires_at };
  },

  deleteLinkCode(code) {
    db.prepare(`DELETE FROM web_link_codes WHERE code = ?`).run(String(code).toUpperCase());
  },

  getWebAccess(guildId, userId) {
    const row = db.prepare(
      `SELECT user_id, level, granted_by, granted_at FROM web_access
       WHERE guild_id = ? AND user_id = ?`
    ).get(guildId, String(userId));
    return row ? mapWebAccess(row) : null;
  },

  listWebAccess(guildId) {
    return db.prepare(
      `SELECT user_id, level, granted_by, granted_at FROM web_access
       WHERE guild_id = ? ORDER BY granted_at`
    ).all(guildId).map(mapWebAccess);
  },

  setWebAccess(guildId, userId, level, grantedBy = null) {
    if (level !== 'read' && level !== 'write') throw new Error(`Niveau d'accès inconnu : ${level}`);

    db.prepare(
      `INSERT INTO web_access (guild_id, user_id, level, granted_by, granted_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(guild_id, user_id)
       DO UPDATE SET level = excluded.level, granted_by = excluded.granted_by, granted_at = excluded.granted_at`
    ).run(guildId, String(userId), level, grantedBy ? String(grantedBy) : null, now());

    return { userId: String(userId), level, grantedBy, grantedAt: now() };
  },

  removeWebAccess(guildId, userId) {
    const result = db.prepare(`DELETE FROM web_access WHERE guild_id = ? AND user_id = ?`)
      .run(guildId, String(userId));
    return Number(result.changes) > 0;
  },

  upsertGuild(guildId, name) {
    db.prepare(
      `INSERT INTO guilds (guild_id, name, seen_at) VALUES (?, ?, ?)
       ON CONFLICT(guild_id) DO UPDATE SET name = excluded.name, seen_at = excluded.seen_at`
    ).run(guildId, name, now());
  },

  getGuilds() {
    return db.prepare(`SELECT guild_id, name FROM guilds ORDER BY name COLLATE NOCASE`)
      .all()
      .map(row => ({ guildId: row.guild_id, name: row.name }));
  },

  setConsent(userId, guildId, document, version) {
    const stamp = now();
    db.prepare(
      `INSERT INTO consents (user_id, guild_id, document, version, accepted_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id, guild_id, document)
       DO UPDATE SET version = excluded.version, accepted_at = excluded.accepted_at`
    ).run(userId, guildId, document, version, stamp);
    return stamp;
  },

  getConsents(userId) {
    return db.prepare(
      `SELECT guild_id, document, version, accepted_at FROM consents WHERE user_id = ?`
    ).all(userId).map(row => ({
      guildId: row.guild_id,
      document: row.document,
      version: row.version,
      acceptedAt: row.accepted_at
    }));
  }
};
