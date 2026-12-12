const config = require('../config');
const database = require('./database');
const { MAX_LEVEL } = require('./levels');

const COOLDOWN_KEY = 'leveling_cooldown_ms';
const ROLES_KEY = 'level_roles';

const MIN_COOLDOWN_MS = 5000;
const MAX_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const DEFAULT_COOLDOWN_MS = 60000;
const MAX_TIERS = 25;

const ROLE_ID = /^\d{17,20}$/;

function defaultCooldownMs() {
  const value = Number(config.levelingCooldownMs);
  return Number.isFinite(value) && value >= MIN_COOLDOWN_MS && value <= MAX_COOLDOWN_MS
    ? value
    : DEFAULT_COOLDOWN_MS;
}

function defaultRoles() {
  return Array.isArray(config.levelRoles) ? config.levelRoles.map(tier => ({ ...tier })) : [];
}

function pruneRoles(list) {
  const roles = [];
  const seen = new Set();

  for (const tier of Array.isArray(list) ? list : []) {
    const level = Number(tier?.level);
    const roleId = String(tier?.roleId ?? '').trim();

    if (!Number.isInteger(level) || level < 2 || level > MAX_LEVEL) continue;
    if (!ROLE_ID.test(roleId) || seen.has(roleId)) continue;

    seen.add(roleId);
    roles.push({ level, roleId });
  }

  return roles.sort((a, b) => a.level - b.level);
}

function validateLevelSettings(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: 'Corps attendu : objet JSON.' };
  }

  const cooldownMs = Number(input.cooldownMs);
  if (!Number.isInteger(cooldownMs) || cooldownMs < MIN_COOLDOWN_MS || cooldownMs > MAX_COOLDOWN_MS) {
    return {
      ok: false,
      error: `cooldownMs doit être un entier entre ${MIN_COOLDOWN_MS} et ${MAX_COOLDOWN_MS}.`
    };
  }

  if (!Array.isArray(input.roles)) {
    return { ok: false, error: 'roles doit être un tableau.' };
  }
  if (input.roles.length > MAX_TIERS) {
    return { ok: false, error: `Maximum ${MAX_TIERS} paliers.` };
  }

  const roles = [];
  const seen = new Set();

  for (const [index, tier] of input.roles.entries()) {
    const level = Number(tier?.level);
    const roleId = String(tier?.roleId ?? '').trim();

    if (!Number.isInteger(level) || level < 2 || level > MAX_LEVEL) {
      return { ok: false, error: `Palier ${index + 1} : niveau hors bornes (2 à ${MAX_LEVEL}).` };
    }
    if (!ROLE_ID.test(roleId)) {
      return { ok: false, error: `Palier ${index + 1} : identifiant de rôle invalide.` };
    }
    if (seen.has(roleId)) {
      return { ok: false, error: `Palier ${index + 1} : ce rôle est déjà utilisé.` };
    }

    seen.add(roleId);
    roles.push({ level, roleId });
  }

  roles.sort((a, b) => a.level - b.level);
  return { ok: true, settings: { cooldownMs, roles } };
}

function getLevelSettings(guildId) {
  let cooldownMs = defaultCooldownMs();
  let roles = defaultRoles();

  if (guildId) {
    const storedCooldown = Number(database.getGuildSetting(guildId, COOLDOWN_KEY));
    if (Number.isInteger(storedCooldown) && storedCooldown >= MIN_COOLDOWN_MS && storedCooldown <= MAX_COOLDOWN_MS) {
      cooldownMs = storedCooldown;
    }

    const storedRoles = database.getGuildSetting(guildId, ROLES_KEY);
    if (storedRoles) {
      try {
        const parsed = JSON.parse(storedRoles);
        if (Array.isArray(parsed)) roles = pruneRoles(parsed);
      } catch {

      }
    }
  }

  return { cooldownMs, roles };
}

function applyLevelSettings(guildId, { cooldownMs, roles }, { persist = true } = {}) {
  const pruned = pruneRoles(roles);

  if (persist && guildId) {
    database.setGuildSetting(guildId, COOLDOWN_KEY, String(cooldownMs));
    database.setGuildSetting(guildId, ROLES_KEY, JSON.stringify(pruned));
  }

  config.levelingCooldownMs = cooldownMs;
  config.levelRoles = pruned;

  return { cooldownMs, roles: pruned };
}

function loadPersistedLevelSettings(guildId) {
  return applyLevelSettings(guildId, getLevelSettings(guildId), { persist: false });
}

module.exports = {
  COOLDOWN_KEY,
  ROLES_KEY,
  MIN_COOLDOWN_MS,
  MAX_COOLDOWN_MS,
  MAX_TIERS,
  validateLevelSettings,
  getLevelSettings,
  applyLevelSettings,
  loadPersistedLevelSettings
};
