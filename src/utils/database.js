const fs = require('fs');
const path = require('path');
const SQL = require('sql.js');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'nebula.sqlite');

// Charger la base existante ou en créer une nouvelle
let filebuffer = null;
try {
  filebuffer = fs.readFileSync(DB_PATH);
} catch (err) {
  // Aucun fichier existant : base vierge
}

const db = new SQL.Database(filebuffer);

// Tables : paramètres par serveur + avertissements
db.run(`CREATE TABLE IF NOT EXISTS guild_settings (
  guild_id TEXT NOT NULL,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (guild_id, key)
)`);

db.run(`CREATE TABLE IF NOT EXISTS warns (
  id TEXT PRIMARY KEY,
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  moderator_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  channel_id TEXT
)`);

db.run(`CREATE TABLE IF NOT EXISTS tickets (
  channel_id TEXT PRIMARY KEY,
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  category TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL
)`);

db.run(`CREATE TABLE IF NOT EXISTS ticket_messages (
  message_id TEXT PRIMARY KEY,
  channel_id TEXT NOT NULL,
  user_id TEXT NOT NULL
)`);

db.run(`CREATE TABLE IF NOT EXISTS mod_actions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL,
  moderator_id TEXT NOT NULL,
  action_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  created_at TEXT NOT NULL
)`);

db.run(`CREATE TABLE IF NOT EXISTS suggestions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  message_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  content TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL
)`);

db.run(`CREATE TABLE IF NOT EXISTS auto_roles (
  guild_id TEXT NOT NULL,
  role_id TEXT NOT NULL,
  PRIMARY KEY (guild_id, role_id)
)`);

db.run(`CREATE TABLE IF NOT EXISTS xp (
  user_id TEXT NOT NULL,
  guild_id TEXT NOT NULL,
  xp INTEGER NOT NULL DEFAULT 0,
  level INTEGER NOT NULL DEFAULT 1,
  last_message TEXT NOT NULL,
  PRIMARY KEY (user_id, guild_id)
)`);

db.run(`CREATE TABLE IF NOT EXISTS guild_features (
  guild_id TEXT NOT NULL,
  feature TEXT NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (guild_id, feature)
)`);

function save() {
  const data = db.export();
  fs.writeFileSync(DB_PATH, data);
}

module.exports = {
  db,
  save,

  /**
   * Ajoute un avertissement en base.
   */
  addWarn(guildId, userId, warn) {
    const stmt = db.prepare(
      `INSERT INTO warns (id, guild_id, user_id, moderator_id, reason, timestamp, channel_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    stmt.run(warn.id, guildId, userId, warn.moderatorId, warn.reason, warn.timestamp, warn.channelId);
    stmt.free();
    save();
  },

  /**
   * Retourne les avertissements d'un utilisateur sur un serveur.
   */
  getWarns(guildId, userId) {
    const stmt = db.prepare(
      `SELECT id, moderator_id, reason, timestamp, channel_id
       FROM warns WHERE guild_id = ? AND user_id = ? ORDER BY timestamp`
    );
    const rows = stmt.all(guildId, userId);
    stmt.free();
    return rows.map(row => ({
      id: row[0],
      moderatorId: row[1],
      reason: row[2],
      timestamp: row[3],
      channelId: row[4]
    }));
  },

  /**
   * Efface tous les avertissements d'un utilisateur sur un serveur.
   * Retourne le nombre d'avertissements supprimés.
   */
  clearWarns(guildId, userId) {
    const stmt = db.prepare(`DELETE FROM warns WHERE guild_id = ? AND user_id = ?`);
    const result = stmt.run(guildId, userId);
    stmt.free();
    save();
    return result.changes;
  },

  /**
   * Récupère un paramètre de serveur (ex: mod_logs_channel_id).
   */
  getGuildSetting(guildId, key) {
    const stmt = db.prepare(`SELECT value FROM guild_settings WHERE guild_id = ? AND key = ?`);
    const row = stmt.get(guildId, key);
    stmt.free();
    return row ? row[0] : null;
  },

  /**
   * Définit ou met à jour un paramètre de serveur.
   */
  setGuildSetting(guildId, key, value) {
    const stmt = db.prepare(
      `INSERT OR REPLACE INTO guild_settings (guild_id, key, value) VALUES (?, ?, ?)`
    );
    stmt.run(guildId, key, value);
    stmt.free();
    save();
  },

  /**
   * Crée un ticket en base.
   */
  createTicket(channelId, guildId, userId, category) {
    const stmt = db.prepare(
      `INSERT INTO tickets (channel_id, guild_id, user_id, category, status, created_at) VALUES (?, ?, ?, ?, 'open', ?)`
    );
    stmt.run(channelId, guildId, userId, category, new Date().toISOString());
    stmt.free();
    save();
  },

  /**
   * Récupère un ticket par son salon.
   */
  getTicket(channelId) {
    const stmt = db.prepare(`SELECT * FROM tickets WHERE channel_id = ?`);
    const row = stmt.get(channelId);
    stmt.free();
    return row ? {
      channelId: row[0],
      guildId: row[1],
      userId: row[2],
      category: row[3],
      status: row[4],
      createdAt: row[5]
    } : null;
  },

  /**
   * Ferme un ticket en base.
   */
  closeTicket(channelId) {
    const stmt = db.prepare(`UPDATE tickets SET status = 'closed' WHERE channel_id = ?`);
    stmt.run(channelId);
    stmt.free();
    save();
  },

  /**
   * Récupère le salon de bienvenue configuré.
   */
  getWelcomeChannel(guildId) {
    return getGuildSetting(guildId, 'welcome_channel_id');
  },

  /**
   * Définit le salon de bienvenue.
   */
  setWelcomeChannel(guildId, channelId) {
    setGuildSetting(guildId, 'welcome_channel_id', channelId);
  },

  /**
   * Récupère l'ID du message de bienvenue.
   */
  getWelcomeMessage(guildId) {
    return getGuildSetting(guildId, 'welcome_message_id');
  },

  /**
   * Définit l'ID du message de bienvenue.
   */
  setWelcomeMessage(guildId, messageId) {
    setGuildSetting(guildId, 'welcome_message_id', messageId);
  },

  /**
   * Enregistre une action de modération pour les stats.
   */
  recordModAction(guildId, moderatorId, actionType, targetId) {
    const stmt = db.prepare(
      `INSERT INTO mod_actions (guild_id, moderator_id, action_type, target_id, created_at) VALUES (?, ?, ?, ?, ?)`
    );
    stmt.run(guildId, moderatorId, actionType, targetId, new Date().toISOString());
    stmt.free();
    save();
  },

  /**
   * Retourne les stats de modération d'un modérateur sur une période.
   */
  getModStats(guildId, moderatorId = null, days = 30) {
    let sql = `SELECT moderator_id, action_type, COUNT(*) as count FROM mod_actions WHERE guild_id = ? AND created_at >= datetime('now', '-${days} days')`;
    const params = [guildId];

    if (moderatorId) {
      sql += ` AND moderator_id = ?`;
      params.push(moderatorId);
    }

    sql += ` GROUP BY moderator_id, action_type`;

    const stmt = db.prepare(sql);
    const rows = stmt.all(...params);
    stmt.free();

    const stats = {};
    for (const row of rows) {
      if (!stats[row[0]]) stats[row[0]] = {};
      stats[row[0]][row[1]] = row[2];
    }
    return stats;
  },

  /**
   * Crée ou met à jour une suggestion.
   */
  createSuggestion(guildId, channelId, messageId, userId, content) {
    const stmt = db.prepare(
      `INSERT INTO suggestions (guild_id, channel_id, message_id, user_id, content, status, created_at) VALUES (?, ?, ?, ?, ?, 'pending', ?)`
    );
    stmt.run(guildId, channelId, messageId, userId, content, new Date().toISOString());
    stmt.free();
    save();
  },

  /**
   * Met à jour le statut d'une suggestion.
   */
  updateSuggestionStatus(messageId, status) {
    const stmt = db.prepare(`UPDATE suggestions SET status = ? WHERE message_id = ?`);
    stmt.run(status, messageId);
    stmt.free();
    save();
  },

  /**
   * Ajoute ou retire un auto-role.
   */
  toggleAutoRole(guildId, roleId) {
    const existing = db.prepare(`SELECT 1 FROM auto_roles WHERE guild_id = ? AND role_id = ?`).get(guildId, roleId);
    if (existing) {
      db.prepare(`DELETE FROM auto_roles WHERE guild_id = ? AND role_id = ?`).run(guildId, roleId);
    } else {
      db.prepare(`INSERT INTO auto_roles (guild_id, role_id) VALUES (?, ?)`).run(guildId, roleId);
    }
    save();
    return !existing;
  },

  /**
   * Liste les auto-roles d'un serveur.
   */
  getAutoRoles(guildId) {
    const stmt = db.prepare(`SELECT role_id FROM auto_roles WHERE guild_id = ?`);
    const rows = stmt.all(guildId);
    stmt.free();
    return rows.map(r => r[0]);
  },

  /**
   * Ajoute de l'XP à un utilisateur et retourne le nouveau niveau.
   */
  addXP(userId, guildId, xpAmount) {
    const row = db.prepare(`SELECT xp, level FROM xp WHERE user_id = ? AND guild_id = ?`).get(userId, guildId);
    let currentXP = row ? row[0] : 0;
    let currentLevel = row ? row[1] : 1;

    currentXP += xpAmount;
    const newLevel = Math.floor(Math.sqrt(currentXP / 50)) + 1;

    if (row) {
      db.prepare(`UPDATE xp SET xp = ?, level = ?, last_message = ? WHERE user_id = ? AND guild_id = ?`)
        .run(currentXP, newLevel, new Date().toISOString(), userId, guildId);
    } else {
      db.prepare(`INSERT INTO xp (user_id, guild_id, xp, level, last_message) VALUES (?, ?, ?, ?, ?)`)
        .run(userId, guildId, currentXP, newLevel, new Date().toISOString());
    }
    save();

    return { xp: currentXP, level: newLevel, leveledUp: newLevel > currentLevel };
  },

  /**
   * Récupère l'XP et le niveau d'un utilisateur.
   */
  getXP(userId, guildId) {
    const row = db.prepare(`SELECT xp, level FROM xp WHERE user_id = ? AND guild_id = ?`).get(userId, guildId);
    return row ? { xp: row[0], level: row[1] } : { xp: 0, level: 1 };
  },

  /**
   * Définit une feature du serveur (ex: xp_enabled, suggestion_channel_id).
   */
  setGuildFeature(guildId, feature, value) {
    const stmt = db.prepare(
      `INSERT OR REPLACE INTO guild_features (guild_id, feature, value) VALUES (?, ?, ?)`
    );
    stmt.run(guildId, feature, value);
    stmt.free();
    save();
  },

  /**
   * Récupère une feature du serveur.
   */
  getGuildFeature(guildId, feature) {
    const stmt = db.prepare(`SELECT value FROM guild_features WHERE guild_id = ? AND feature = ?`);
    const row = stmt.get(guildId, feature);
    stmt.free();
    return row ? row[0] : null;
  }
};
