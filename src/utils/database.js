const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'nebula.sqlite');

const db = new DatabaseSync(DB_PATH);

// Tables : paramètres par serveur + avertissements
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

// Migration : ajout des colonnes aux bases existantes
for (const [column, ddl] of [
  ['verified', `ALTER TABLE links ADD COLUMN verified INTEGER NOT NULL DEFAULT 0`],
  ['status', `ALTER TABLE links ADD COLUMN status TEXT NOT NULL DEFAULT 'pending'`]
]) {
  const exists = db.prepare(`PRAGMA table_info(links)`).all().some(c => c.name === column);
  if (!exists) db.exec(ddl);
}

// Index pour les requêtes fréquentes
db.exec(`CREATE INDEX IF NOT EXISTS idx_mod_actions_guild ON mod_actions (guild_id, created_at)`);
db.exec(`CREATE INDEX IF NOT EXISTS idx_warns_user ON warns (guild_id, user_id)`);
db.exec(`CREATE INDEX IF NOT EXISTS idx_xp_guild ON xp (guild_id, xp DESC)`);
db.exec(`CREATE INDEX IF NOT EXISTS idx_tickets_user ON tickets (guild_id, user_id, status)`);

const now = () => new Date().toISOString();

/**
 * Transforme une ligne de la table links en objet exploitable.
 */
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

/**
 * Toutes les liaisons d'un serveur qui réclament un même pseudo
 * (comparaison insensible à la casse).
 */
function getLinksByMCName(guildId, mcName) {
  const wanted = String(mcName ?? '').toLowerCase();
  return db.prepare(`SELECT * FROM links WHERE guild_id = ?`).all(guildId)
    .filter(row => row.mc_name.toLowerCase() === wanted)
    .map(mapLink);
}

module.exports = {
  db,

  /**
   * Compatibilité : node:sqlite écrit immédiatement, plus besoin d'export manuel.
   */
  save() {},

  /**
   * Ajoute un avertissement en base.
   */
  addWarn(guildId, userId, warn) {
    db.prepare(
      `INSERT INTO warns (id, guild_id, user_id, moderator_id, reason, timestamp, channel_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(warn.id, guildId, userId, warn.moderatorId, warn.reason, warn.timestamp, warn.channelId ?? null);
  },

  /**
   * Retourne les avertissements d'un utilisateur sur un serveur.
   */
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

  /**
   * Efface tous les avertissements d'un utilisateur sur un serveur.
   * Retourne le nombre d'avertissements supprimés.
   */
  clearWarns(guildId, userId) {
    const result = db.prepare(`DELETE FROM warns WHERE guild_id = ? AND user_id = ?`).run(guildId, userId);
    return Number(result.changes);
  },

  /**
   * Récupère un paramètre de serveur (ex: mod_logs_channel_id).
   */
  getGuildSetting(guildId, key) {
    const row = db.prepare(`SELECT value FROM guild_settings WHERE guild_id = ? AND key = ?`).get(guildId, key);
    return row ? row.value : null;
  },

  /**
   * Définit ou met à jour un paramètre de serveur.
   */
  setGuildSetting(guildId, key, value) {
    db.prepare(
      `INSERT OR REPLACE INTO guild_settings (guild_id, key, value) VALUES (?, ?, ?)`
    ).run(guildId, key, value);
  },

  /**
   * Crée un ticket en base.
   */
  createTicket(channelId, guildId, userId, category) {
    db.prepare(
      `INSERT OR REPLACE INTO tickets (channel_id, guild_id, user_id, category, status, created_at)
       VALUES (?, ?, ?, ?, 'open', ?)`
    ).run(channelId, guildId, userId, category, now());
  },

  /**
   * Récupère un ticket par son salon.
   */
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

  /**
   * Ferme un ticket en base.
   */
  closeTicket(channelId) {
    db.prepare(`UPDATE tickets SET status = 'closed' WHERE channel_id = ?`).run(channelId);
  },

  /**
   * Liste les tickets encore ouverts d'un membre sur un serveur.
   */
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

  /**
   * Récupère le salon de bienvenue configuré.
   */
  getWelcomeChannel(guildId) {
    return this.getGuildSetting(guildId, 'welcome_channel_id');
  },

  /**
   * Définit le salon de bienvenue.
   */
  setWelcomeChannel(guildId, channelId) {
    this.setGuildSetting(guildId, 'welcome_channel_id', channelId);
  },

  /**
   * Récupère l'ID du message de bienvenue.
   */
  getWelcomeMessage(guildId) {
    return this.getGuildSetting(guildId, 'welcome_message_id');
  },

  /**
   * Définit l'ID du message de bienvenue.
   */
  setWelcomeMessage(guildId, messageId) {
    this.setGuildSetting(guildId, 'welcome_message_id', messageId);
  },

  /**
   * Enregistre une action de modération pour les stats.
   */
  recordModAction(guildId, moderatorId, actionType, targetId) {
    db.prepare(
      `INSERT INTO mod_actions (guild_id, moderator_id, action_type, target_id, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(guildId, moderatorId, actionType, targetId, now());
  },

  /**
   * Retourne les stats de modération sur une période.
   * Forme : { moderatorId: { WARN: 3, BAN: 1 } }
   */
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

  /**
   * Crée une suggestion.
   */
  createSuggestion(guildId, channelId, messageId, userId, content) {
    db.prepare(
      `INSERT INTO suggestions (guild_id, channel_id, message_id, user_id, content, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'pending', ?)`
    ).run(guildId, channelId, messageId, userId, content, now());
  },

  /**
   * Met à jour le statut d'une suggestion.
   */
  updateSuggestionStatus(messageId, status) {
    db.prepare(`UPDATE suggestions SET status = ? WHERE message_id = ?`).run(status, messageId);
  },

  /**
   * Ajoute ou retire un auto-role. Retourne true si ajouté, false si retiré.
   */
  toggleAutoRole(guildId, roleId) {
    const existing = db.prepare(`SELECT 1 AS found FROM auto_roles WHERE guild_id = ? AND role_id = ?`).get(guildId, roleId);
    if (existing) {
      db.prepare(`DELETE FROM auto_roles WHERE guild_id = ? AND role_id = ?`).run(guildId, roleId);
      return false;
    }
    db.prepare(`INSERT INTO auto_roles (guild_id, role_id) VALUES (?, ?)`).run(guildId, roleId);
    return true;
  },

  /**
   * Liste les auto-roles d'un serveur.
   */
  getAutoRoles(guildId) {
    return db.prepare(`SELECT role_id FROM auto_roles WHERE guild_id = ?`).all(guildId).map(r => r.role_id);
  },

  /**
   * Ajoute de l'XP à un utilisateur et retourne le nouveau niveau.
   */
  addXP(userId, guildId, xpAmount) {
    const row = db.prepare(`SELECT xp, level FROM xp WHERE user_id = ? AND guild_id = ?`).get(userId, guildId);
    const currentXP = (row ? row.xp : 0) + xpAmount;
    const currentLevel = row ? row.level : 1;
    const newLevel = Math.floor(Math.sqrt(currentXP / 50)) + 1;

    if (row) {
      db.prepare(`UPDATE xp SET xp = ?, level = ?, last_message = ? WHERE user_id = ? AND guild_id = ?`)
        .run(currentXP, newLevel, now(), userId, guildId);
    } else {
      db.prepare(`INSERT INTO xp (user_id, guild_id, xp, level, last_message) VALUES (?, ?, ?, ?, ?)`)
        .run(userId, guildId, currentXP, newLevel, now());
    }

    return { xp: currentXP, level: newLevel, leveledUp: newLevel > currentLevel };
  },

  /**
   * Récupère l'XP et le niveau d'un utilisateur.
   */
  getXP(userId, guildId) {
    const row = db.prepare(`SELECT xp, level FROM xp WHERE user_id = ? AND guild_id = ?`).get(userId, guildId);
    return row ? { xp: row.xp, level: row.level } : { xp: 0, level: 1 };
  },

  /**
   * Retourne le classement XP d'un serveur.
   * Forme : [{ userId, xp, level }]
   */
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

  /**
   * Position d'un membre dans le classement XP (1 = premier).
   */
  getXPRank(guildId, userId) {
    const row = db.prepare(
      `SELECT COUNT(*) AS higher FROM xp
       WHERE guild_id = ? AND xp > COALESCE((SELECT xp FROM xp WHERE user_id = ? AND guild_id = ?), 0)`
    ).get(guildId, userId, guildId);
    return Number(row.higher) + 1;
  },

  /**
   * Lie un compte Minecraft à un membre Discord.
   * `status` : 'verified' (identité prouvée), 'pending' (à valider par le staff)
   * ou 'linked' (liaison simple, non vérifiable).
   */
  linkAccount(guildId, userId, mcName, mcUuid, { verified = false, status = 'pending' } = {}) {
    db.prepare(
      `INSERT OR REPLACE INTO links (guild_id, user_id, mc_name, mc_uuid, verified, status, linked_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(guildId, userId, mcName, mcUuid ?? null, verified ? 1 : 0, status, now());
  },

  /**
   * Valide une demande de liaison en attente.
   * Retourne true si une demande a bien été mise à jour.
   */
  approveLink(guildId, userId) {
    const result = db.prepare(
      `UPDATE links SET status = 'verified' WHERE guild_id = ? AND user_id = ? AND status = 'pending'`
    ).run(guildId, userId);
    return Number(result.changes) > 0;
  },

  /**
   * Refuse et supprime une demande de liaison en attente.
   */
  rejectLink(guildId, userId) {
    const result = db.prepare(
      `DELETE FROM links WHERE guild_id = ? AND user_id = ? AND status = 'pending'`
    ).run(guildId, userId);
    return Number(result.changes) > 0;
  },

  /**
   * Liste les demandes de liaison en attente d'un serveur.
   */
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

  /**
   * Retire la liaison Minecraft d'un membre. Retourne true si une liaison existait.
   */
  unlinkAccount(guildId, userId) {
    const result = db.prepare(`DELETE FROM links WHERE guild_id = ? AND user_id = ?`).run(guildId, userId);
    return Number(result.changes) > 0;
  },

  /**
   * Récupère la liaison Minecraft d'un membre.
   */
  getLink(guildId, userId) {
    const row = db.prepare(`SELECT * FROM links WHERE guild_id = ? AND user_id = ?`).get(guildId, userId);
    return row ? mapLink(row) : null;
  },

  /**
   * Retrouve le membre Discord associé à un pseudo Minecraft.
   * Priorité à la liaison validée : deux joueurs peuvent réclamer le même
   * pseudo, seul celui confirmé par le staff fait foi.
   */
  getLinkByMCName(guildId, mcName) {
    const rows = getLinksByMCName(guildId, mcName);
    if (!rows.length) return null;

    return rows.find(r => r.status === 'verified') ?? rows.find(r => r.status === 'linked') ?? rows[0];
  },

  /**
   * Toutes les liaisons d'un serveur réclamant un même pseudo.
   * En serveur cracké, rien ne prouve qu'un joueur possède son pseudo :
   * un conflit se règle par le staff, pas par l'API Mojang.
   */
  getLinksByMCName,

  /**
   * Vrai si un membre autre que `userId` réclame déjà ce pseudo.
   */
  isMCNameTakenByOther(guildId, mcName, userId) {
    return getLinksByMCName(guildId, mcName).some(row => row.userId !== userId);
  },

  /**
   * Définit une feature du serveur (ex: xp_enabled, suggestion_channel_id).
   */
  setGuildFeature(guildId, feature, value) {
    db.prepare(
      `INSERT OR REPLACE INTO guild_features (guild_id, feature, value) VALUES (?, ?, ?)`
    ).run(guildId, feature, String(value));
  },

  /**
   * Récupère une feature du serveur.
   */
  getGuildFeature(guildId, feature) {
    const row = db.prepare(`SELECT value FROM guild_features WHERE guild_id = ? AND feature = ?`).get(guildId, feature);
    return row ? row.value : null;
  }
};
