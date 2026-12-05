const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const config = require('../config');
const { levelFromXp } = require('./levels');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// `config.dbPath` est relatif à la racine du projet (ou absolu).
const DB_PATH = path.resolve(__dirname, '..', '..', config.dbPath || 'data/nebula.sqlite');
const DB_DIR = path.dirname(DB_PATH);
if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}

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

// Un vote par membre et par suggestion. `vote` vaut 'up' ou 'down' ; la ligne
// disparaît quand le membre retire son vote.
db.exec(`CREATE TABLE IF NOT EXISTS suggestion_votes (
  message_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  vote TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (message_id, user_id)
)`);

// Cooldown anti-spam des messages, en base : un redémarrage ne doit pas
// permettre de récolter deux fois l'XP d'une même fenêtre. Table distincte
// de `xp.last_message`, que l'XP vocal écrit aussi.
db.exec(`CREATE TABLE IF NOT EXISTS xp_message_cooldowns (
  user_id TEXT NOT NULL,
  guild_id TEXT NOT NULL,
  last_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, guild_id)
)`);

// Journal des modifications manuelles d'XP : qui a touché au compte, de
// combien, et l'état avant/après. `mod_actions` garde l'action, cette table
// garde le détail chiffré.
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

// Cooldown générique des commandes : une ligne par membre, serveur et
// commande. Distinct de `xp_message_cooldowns`, qui suit un rythme propre et
// est lu à chaque message.
db.exec(`CREATE TABLE IF NOT EXISTS command_cooldowns (
  user_id TEXT NOT NULL,
  guild_id TEXT NOT NULL,
  command TEXT NOT NULL,
  last_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, guild_id, command)
)`);

// Comptes du site. `user_id` est l'identifiant Discord : c'est lui qui relie un
// compte à ses consentements par serveur. Le mot de passe n'est jamais stocké,
// seulement son condensat scrypt et le sel qui l'accompagne.
db.exec(`CREATE TABLE IF NOT EXISTS web_users (
  user_id TEXT PRIMARY KEY,
  username TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_login_at TEXT
)`);

// Sessions ouvertes : la valeur du cookie n'est pas stockée, seulement son
// condensat. Une fuite de la base ne permet donc pas de rejouer une session.
db.exec(`CREATE TABLE IF NOT EXISTS web_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
)`);

// Codes de liaison à usage unique : `/site-link` en génère un dans Discord, le
// site le consomme pour prouver l'identité Discord du compte qu'il crée.
// Sans ce détour, n'importe qui pourrait s'inscrire avec l'identifiant d'un
// autre membre et lire ses consentements.
db.exec(`CREATE TABLE IF NOT EXISTS web_link_codes (
  code TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
)`);

// Accès au tableau de bord, serveur par serveur. `level` vaut 'read'
// (consultation) ou 'write' (consultation + enregistrement des réglages).
// La clé est un identifiant Discord de compte : la ligne peut exister avant
// que la personne ne crée son compte de site.
db.exec(`CREATE TABLE IF NOT EXISTS web_access (
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  level TEXT NOT NULL,
  granted_by TEXT,
  granted_at TEXT NOT NULL,
  PRIMARY KEY (guild_id, user_id)
)`);

// Acceptation des documents légaux, serveur par serveur. `version` permet de
// redemander l'accord quand un texte change, sans effacer l'historique.
db.exec(`CREATE TABLE IF NOT EXISTS consents (
  user_id TEXT NOT NULL,
  guild_id TEXT NOT NULL,
  document TEXT NOT NULL,
  version TEXT NOT NULL,
  accepted_at TEXT NOT NULL,
  PRIMARY KEY (user_id, guild_id, document)
)`);

// Serveurs connus du site, alimentés à la connexion du bot : la page « Compte »
// les liste sans avoir à interroger Discord.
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

// Migration : ajout des colonnes aux bases existantes
for (const [column, ddl] of [
  ['verified', `ALTER TABLE links ADD COLUMN verified INTEGER NOT NULL DEFAULT 0`],
  ['status', `ALTER TABLE links ADD COLUMN status TEXT NOT NULL DEFAULT 'pending'`]
]) {
  const exists = db.prepare(`PRAGMA table_info(links)`).all().some(c => c.name === column);
  if (!exists) {
    db.exec(ddl);
    // Les lignes antérieures n'étaient jamais en attente : le défaut
    // 'pending' les aurait rendues invisibles comme liaisons actives.
    if (column === 'status') {
      db.exec(`UPDATE links SET status = CASE WHEN verified = 1 THEN 'verified' ELSE 'linked' END`);
    }
  }
}

// Raison d'une action de modération : sans elle, un dossier `/case` ne dirait
// que qui a sanctionné qui, et quand. Nullable : les lignes antérieures n'en
// ont pas.
for (const [column, ddl] of [
  ['reason', `ALTER TABLE mod_actions ADD COLUMN reason TEXT`]
]) {
  const exists = db.prepare(`PRAGMA table_info(mod_actions)`).all().some(c => c.name === column);
  if (!exists) db.exec(ddl);
}

// Date du premier franchissement du seuil de votes. Sert à ne prévenir le
// staff qu'une seule fois par suggestion.
for (const [column, ddl] of [
  ['alerted_at', `ALTER TABLE suggestions ADD COLUMN alerted_at TEXT`]
]) {
  const exists = db.prepare(`PRAGMA table_info(suggestions)`).all().some(c => c.name === column);
  if (!exists) db.exec(ddl);
}

// Index pour les requêtes fréquentes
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
 * Transforme une ligne de web_access en objet exploitable.
 */
function mapWebAccess(row) {
  return {
    userId: row.user_id,
    level: row.level,
    grantedBy: row.granted_by ?? null,
    grantedAt: row.granted_at
  };
}

/**
 * Transforme une ligne de mod_actions en objet exploitable.
 */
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

/**
 * Paramètre de serveur (ex: welcome_channel_id).
 * Fonctions de module et non méthodes de l'objet exporté : elles sont
 * toujours appelées après déstructuration, où `this` n'existe pas.
 */
function getGuildSetting(guildId, key) {
  const row = db.prepare(`SELECT value FROM guild_settings WHERE guild_id = ? AND key = ?`).get(guildId, key);
  return row ? row.value : null;
}

function setGuildSetting(guildId, key, value) {
  db.prepare(
    `INSERT OR REPLACE INTO guild_settings (guild_id, key, value) VALUES (?, ?, ?)`
  ).run(guildId, key, value);
}

/**
 * Décompte des votes d'une suggestion, et vote du membre demandé.
 * Forme : { up, down, mine: 'up' | 'down' | null }
 */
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

/**
 * Enregistre le vote d'un membre sur une suggestion.
 * Un même vote répété l'annule ; un vote opposé le remplace.
 * Retourne le nouveau décompte, avec le vote du membre dans `mine`.
 */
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

/**
 * XP et niveau d'un membre. Un membre sans ligne est au niveau 1 sans XP.
 */
function getXP(userId, guildId) {
  const row = db.prepare(`SELECT xp, level FROM xp WHERE user_id = ? AND guild_id = ?`).get(userId, guildId);
  return row ? { xp: row.xp, level: row.level } : { xp: 0, level: 1 };
}

/**
 * Date du dernier message crédité d'XP (ISO), ou null si inconnue.
 * Sert à faire survivre le cooldown anti-spam à un redémarrage.
 */
function getLastXPAt(userId, guildId) {
  const row = db.prepare(`SELECT last_message FROM xp WHERE user_id = ? AND guild_id = ?`).get(userId, guildId);
  return row ? row.last_message : null;
}

/**
 * Fixe l'XP d'un membre à une valeur absolue ; le niveau est recalculé et une
 * valeur négative est ramenée à 0. Retourne l'état avant et après.
 * `last_message` est laissé tel quel : la modification est manuelle.
 */
function setXP(userId, guildId, xpAmount) {
  const before = getXP(userId, guildId);
  const xp = Math.max(0, Math.floor(Number(xpAmount) || 0));
  const level = levelFromXp(xp);

  // `last_message` n'est pas touché : la modification est manuelle, elle ne
  // doit pas réarmer le cooldown anti-spam des messages.
  db.prepare(
    `INSERT INTO xp (user_id, guild_id, xp, level, last_message) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id, guild_id) DO UPDATE SET xp = excluded.xp, level = excluded.level`
  ).run(userId, guildId, xp, level, now());

  return { before, after: { xp, level } };
}

/**
 * Date (ms) du dernier message qui a rapporté de l'XP, ou null.
 */
function getMessageCooldown(userId, guildId) {
  const row = db.prepare(
    `SELECT last_at FROM xp_message_cooldowns WHERE user_id = ? AND guild_id = ?`
  ).get(userId, guildId);
  return row ? Number(row.last_at) : null;
}

/**
 * Enregistre le message qui vient de rapporter de l'XP.
 */
function setMessageCooldown(userId, guildId, at = Date.now()) {
  db.prepare(
    `INSERT OR REPLACE INTO xp_message_cooldowns (user_id, guild_id, last_at) VALUES (?, ?, ?)`
  ).run(userId, guildId, at);
}

/**
 * Remet un membre à zéro. Retourne l'état avant modification.
 */
function resetXP(userId, guildId) {
  return setXP(userId, guildId, 0).before;
}

/**
 * Cooldown d'une commande : enregistre le passage et dit si l'appel est
 * autorisé. `last` est la date (ms) du précédent appel, ou null.
 * Un membre différent ou une commande différente ne se marchent pas dessus.
 */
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

  /**
   * Compatibilité : node:sqlite écrit immédiatement, plus besoin d'export manuel.
   */
  save() {},

  /**
   * Ferme proprement la base (appelé à l'arrêt du bot).
   */
  close() {
    try {
      db.close();
    } catch {
      // Base déjà fermée : rien à faire.
    }
  },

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
  getGuildSetting,

  /**
   * Définit ou met à jour un paramètre de serveur.
   */
  setGuildSetting,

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
   * Cooldown d'une commande (voir takeCommandCooldown).
   */
  takeCommandCooldown,

  /**
   * Trace une modification manuelle d'XP. `kind` : 'give', 'set' ou 'reset'.
   */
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

  /**
   * Dernières modifications manuelles d'XP d'un membre.
   * Forme : [{ moderatorId, kind, delta, xpBefore, xpAfter, createdAt }]
   */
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

  /**
   * Marque une suggestion comme signalée au staff.
   * Retourne true au premier appel seulement : l'appelant peut prévenir sans
   * risquer de répéter l'alerte à chaque vote.
   */
  markSuggestionAlerted(messageId) {
    const result = db.prepare(
      `UPDATE suggestions SET alerted_at = ? WHERE message_id = ? AND alerted_at IS NULL`
    ).run(now(), messageId);
    return Number(result.changes) > 0;
  },

  /**
   * Enregistre une action de modération pour les stats et pour `/case`.
   * `reason` est la raison saisie par le staff, quand la commande en accepte
   * une. Retourne le numéro de dossier attribué.
   */
  recordModAction(guildId, moderatorId, actionType, targetId, reason = null) {
    const result = db.prepare(
      `INSERT INTO mod_actions (guild_id, moderator_id, action_type, target_id, reason, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(guildId, moderatorId, actionType, targetId, reason ? String(reason) : null, now());
    return Number(result.lastInsertRowid);
  },

  /**
   * Un dossier de modération par son numéro, ou null s'il n'existe pas sur ce
   * serveur. Forme : { id, guildId, moderatorId, actionType, targetId, reason, createdAt }
   */
  getModAction(guildId, id) {
    const row = db.prepare(
      `SELECT id, guild_id, moderator_id, action_type, target_id, reason, created_at
       FROM mod_actions WHERE guild_id = ? AND id = ?`
    ).get(guildId, Number(id));
    return row ? mapModAction(row) : null;
  },

  /**
   * Derniers dossiers visant un membre, du plus récent au plus ancien.
   * Forme : [{ id, guildId, moderatorId, actionType, targetId, reason, createdAt }]
   */
  getModActionsFor(guildId, targetId, limit = 5) {
    return db.prepare(
      `SELECT id, guild_id, moderator_id, action_type, target_id, reason, created_at
       FROM mod_actions WHERE guild_id = ? AND target_id = ?
       ORDER BY id DESC LIMIT ?`
    ).all(guildId, targetId, Number(limit)).map(mapModAction);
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
   * Suggestion par son message. Forme : { guildId, channelId, userId, content, status } ou null.
   */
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

  /**
   * Vote d'un membre sur une suggestion (voir setSuggestionVote).
   */
  setSuggestionVote,

  /**
   * Décompte des votes d'une suggestion.
   */
  getSuggestionVotes,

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
   * Un montant négatif (retrait manuel) ne descend jamais sous zéro.
   */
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

  /**
   * Récupère l'XP et le niveau d'un utilisateur.
   */
  getXP,

  /**
   * Date du dernier message crédité d'XP (ISO), ou null si inconnue.
   * Sert à faire survivre le cooldown anti-spam à un redémarrage.
   */
  getLastXPAt,

  /**
   * Fixe l'XP d'un membre à une valeur absolue (voir setXP).
   */
  setXP,

  /**
   * Remet un membre à zéro. Retourne l'état avant modification.
   */
  resetXP,

  /**
   * Cooldown XP des messages, persisté en base (survit au redémarrage).
   */
  getMessageCooldown,

  /**
   * Enregistre le dernier message crédité d'XP.
   */
  setMessageCooldown,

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
   * Rétrograde les autres détenteurs validés d'un pseudo en 'linked'.
   * Rien n'est supprimé : le staff peut revenir sur sa décision.
   */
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

    return rows.find(r => r.status === 'verified')
      ?? rows.find(r => r.status === 'linked')
      ?? rows.find(r => r.status === 'pending')
      ?? rows[0];
  },

  /**
   * Membre Discord qui détient réellement ce pseudo (liaison validée ou
   * liaison simple). Une simple demande `pending` ne compte pas : elle ne
   * prouve rien et peut appartenir au membre qui interroge.
   */
  getClaimedLinkByMCName(guildId, mcName) {
    const rows = getLinksByMCName(guildId, mcName);
    return rows.find(r => r.status === 'verified')
      ?? rows.find(r => r.status === 'linked')
      ?? null;
  },

  /**
   * Toutes les liaisons d'un serveur réclamant un même pseudo.
   * En serveur cracké, rien ne prouve qu'un joueur possède son pseudo :
   * un conflit se règle par le staff, pas par l'API Mojang.
   */
  getLinksByMCName,

  /**
   * Vrai si ce membre a déjà une demande de liaison en attente sur ce pseudo.
   */
  hasPendingLink(guildId, mcName, userId) {
    return getLinksByMCName(guildId, mcName)
      .some(row => row.userId === userId && row.status === 'pending');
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
  },

  /*
   * Comptes du site et sessions.
   */

  /**
   * Crée un compte du site. `userId` est l'identifiant Discord vérifié en amont
   * par un code de liaison émis dans Discord.
   * Retourne false si le pseudo est déjà pris.
   */
  createWebUser({ userId, username, passwordHash, passwordSalt }) {
    const taken = db.prepare(`SELECT 1 AS found FROM web_users WHERE username = ?`).get(username);
    if (taken) return false;

    db.prepare(
      `INSERT OR REPLACE INTO web_users (user_id, username, password_hash, password_salt, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(userId, username, passwordHash, passwordSalt, now());

    return true;
  },

  /**
   * Compte par pseudo (insensible à la casse) ou par identifiant Discord.
   */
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

  /**
   * Ouvre une session. Seul le condensat du jeton est stocké.
   */
  createWebSession(tokenHash, userId, expiresAt) {
    const stamp = now();
    db.prepare(
      `INSERT INTO web_sessions (token_hash, user_id, created_at, last_seen_at, expires_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(tokenHash, userId, stamp, stamp, expiresAt);
  },

  /**
   * Session valide pour ce condensat, ou null si inconnue ou expirée.
   * La date de dernière visite est rafraîchie au passage.
   */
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

  /**
   * Purge les sessions échues. Retourne le nombre de lignes supprimées.
   */
  pruneWebSessions(at = Date.now()) {
    const result = db.prepare(`DELETE FROM web_sessions WHERE expires_at <= ?`).run(new Date(at).toISOString());
    return Number(result.changes);
  },

  /**
   * Purge les cooldowns périmés des deux tables. Elles ne servent qu'à
   * comparer un horodatage : garder des lignes plus vieilles que la plus large
   * fenêtre du bot ne sert à rien et les laisse grossir sans fin.
   * Retourne { commands, messages }.
   */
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

  /*
   * Codes de liaison : émis dans Discord par /site-link, consommés une fois
   * par le site pour prouver l'identité Discord du compte créé.
   */

  createLinkCode(code, userId, expiresAt) {
    db.prepare(
      `INSERT OR REPLACE INTO web_link_codes (code, user_id, created_at, expires_at)
       VALUES (?, ?, ?, ?)`
    ).run(code, userId, now(), expiresAt);
  },

  /**
   * Code encore valable. Ne le consomme pas : l'appelant décide quand.
   */
  getLinkCode(code, at = Date.now()) {
    const row = db.prepare(`SELECT * FROM web_link_codes WHERE code = ?`).get(String(code).toUpperCase());
    if (!row) return null;
    if (Date.parse(row.expires_at) <= at) return null;
    return { code: row.code, userId: row.user_id, expiresAt: row.expires_at };
  },

  deleteLinkCode(code) {
    db.prepare(`DELETE FROM web_link_codes WHERE code = ?`).run(String(code).toUpperCase());
  },

  /*
   * Accès au tableau de bord : qui peut consulter ou régler un serveur.
   */

  /**
   * Accès accordé à un compte sur un serveur, ou null.
   * Forme : { userId, level, grantedBy, grantedAt }
   */
  getWebAccess(guildId, userId) {
    const row = db.prepare(
      `SELECT user_id, level, granted_by, granted_at FROM web_access
       WHERE guild_id = ? AND user_id = ?`
    ).get(guildId, String(userId));
    return row ? mapWebAccess(row) : null;
  },

  /**
   * Accès accordés sur un serveur, du plus ancien au plus récent.
   * Forme : [{ userId, level, grantedBy, grantedAt }]
   */
  listWebAccess(guildId) {
    return db.prepare(
      `SELECT user_id, level, granted_by, granted_at FROM web_access
       WHERE guild_id = ? ORDER BY granted_at`
    ).all(guildId).map(mapWebAccess);
  },

  /**
   * Accorde ou remplace l'accès d'un compte ('read' ou 'write').
   * Retourne l'accès enregistré.
   */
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

  /**
   * Retire l'accès d'un compte. Retourne true si une ligne a été supprimée.
   */
  removeWebAccess(guildId, userId) {
    const result = db.prepare(`DELETE FROM web_access WHERE guild_id = ? AND user_id = ?`)
      .run(guildId, String(userId));
    return Number(result.changes) > 0;
  },

  /*
   * Serveurs connus et consentements.
   */

  /**
   * Enregistre ou renomme un serveur (appelé à la connexion du bot).
   */
  upsertGuild(guildId, name) {
    db.prepare(
      `INSERT INTO guilds (guild_id, name, seen_at) VALUES (?, ?, ?)
       ON CONFLICT(guild_id) DO UPDATE SET name = excluded.name, seen_at = excluded.seen_at`
    ).run(guildId, name, now());
  },

  /**
   * Serveurs connus, triés par nom. Forme : [{ guildId, name }]
   */
  getGuilds() {
    return db.prepare(`SELECT guild_id, name FROM guilds ORDER BY name COLLATE NOCASE`)
      .all()
      .map(row => ({ guildId: row.guild_id, name: row.name }));
  },

  /**
   * Enregistre l'acceptation d'un document pour un serveur. Retourne la date
   * d'acceptation, relue en base (une seule ligne par document et par serveur).
   */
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

  /**
   * Consentements d'un compte. Forme : [{ guildId, document, version, acceptedAt }]
   */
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
