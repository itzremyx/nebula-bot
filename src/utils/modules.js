/**
 * Modules de réglage : un registre déclaratif, une entrée par valeur
 * modifiable, et trois opérations — lire, valider, enregistrer.
 *
 * Tout ce qui se règle sans redémarrer passe par ici, que ce soit depuis
 * `/setup` ou depuis la page « Modules » du site (qui écrit via l'API du bot).
 * Ajouter un réglage = ajouter une entrée dans `SETTINGS` : la page, l'API et
 * la validation suivent sans autre modification.
 */
const config = require('../config');
const database = require('./database');
const { getLevelSettings, applyLevelSettings } = require('./levelSettings');

const CHANNEL_ID = /^\d{17,20}$/;

const GROUP_LABELS = {
  progression: 'Progression',
  vocal: 'Vocal',
  suggestions: 'Suggestions',
  accueil: 'Salons et accueil'
};

/**
 * Entrée adossée à `guild_settings` : lecture et écriture typées, valeur
 * par défaut quand rien n'est enregistré.
 */
function storedSetting({ storage = 'guild_settings', ...spec }) {
  const read = guildId => {
    const raw = storage === 'guild_features'
      ? database.getGuildFeature(guildId, spec.key)
      : database.getGuildSetting(guildId, spec.key);

    if (raw === null || raw === undefined) return spec.default;
    if (spec.type === 'bool') return raw === 'true';
    if (spec.type === 'number') {
      const value = Number(raw);
      return Number.isFinite(value) ? value : spec.default;
    }
    return String(raw);
  };

  const write = (guildId, value) => {
    const stored = spec.type === 'bool' ? (value ? 'true' : 'false') : String(value);
    if (storage === 'guild_features') {
      database.setGuildFeature(guildId, spec.key, stored);
    } else {
      database.setGuildSetting(guildId, spec.key, stored);
    }
  };

  return { ...spec, storage, read, write };
}

/**
 * Le cooldown des messages vit dans `levelSettings` : cette entrée y délègue
 * pour que `src/events/leveling.js`, qui lit `config` directement, suive la
 * même valeur sans redémarrage.
 */
const levelingCooldown = {
  key: 'leveling_cooldown_ms',
  group: 'progression',
  label: 'Fenêtre de refroidissement',
  type: 'number',
  min: 5000,
  max: 86400000,
  step: 1000,
  unit: 'ms',
  default: 60000,
  hint: 'Un seul gain d\'XP écrit par membre et par fenêtre.',
  read: guildId => getLevelSettings(guildId).cooldownMs,
  write: (guildId, value) => {
    const current = getLevelSettings(guildId);
    applyLevelSettings(guildId, { cooldownMs: value, roles: current.roles });
  }
};

const SETTINGS = [
  storedSetting({
    key: 'xp_enabled',
    group: 'progression',
    label: 'Progression active',
    type: 'bool',
    storage: 'guild_features',
    default: false,
    hint: 'XP écrit et vocal, montées de niveau et rôles de récompense.'
  }),
  levelingCooldown,

  storedSetting({
    key: 'voice_min_members',
    group: 'vocal',
    label: 'Membres minimum en vocal',
    type: 'number',
    min: 1,
    max: 10,
    step: 1,
    unit: 'membres',
    default: 2,
    hint: 'En dessous, la présence ne rapporte rien. Seul, on n\'échange rien.'
  }),

  storedSetting({
    key: 'suggestion_channel_id',
    group: 'suggestions',
    label: 'Salon des suggestions',
    type: 'channel',
    storage: 'guild_features',
    default: '',
    hint: 'Salon où /suggest publie les idées.'
  }),
  storedSetting({
    key: 'suggestion_threshold',
    group: 'suggestions',
    label: 'Seuil d\'alerte',
    type: 'number',
    min: 0,
    max: 50,
    step: 1,
    unit: 'votes',
    default: 0,
    hint: 'Solde de votes (pour moins contre) qui prévient le staff, une seule fois. Zéro désactive.'
  }),
  storedSetting({
    key: 'suggest_cooldown_ms',
    group: 'suggestions',
    label: 'Délai entre deux idées',
    type: 'number',
    min: 0,
    max: 86400000,
    step: 10000,
    unit: 'ms',
    default: 60000,
    hint: 'Temps d\'attente par membre avant une nouvelle suggestion.'
  }),

  storedSetting({
    key: 'mod_logs_channel_id',
    group: 'accueil',
    label: 'Salon des logs',
    type: 'channel',
    default: '',
    hint: 'Salon de journal de modération. Vide : `modLogsChannelId` du fichier de configuration.'
  }),
  storedSetting({
    key: 'welcome_channel_id',
    group: 'accueil',
    label: 'Salon de bienvenue',
    type: 'channel',
    default: '',
    hint: 'Salon où les nouveaux membres sont accueillis.'
  })
];

const BY_KEY = new Map(SETTINGS.map(entry => [entry.key, entry]));

/**
 * Valeur effective d'un réglage pour un serveur, valeur par défaut comprise.
 * `null` si la clé n'existe pas : le registre fait foi, pas l'appelant.
 */
function getModuleValue(guildId, key) {
  const entry = BY_KEY.get(key);
  if (!entry) return null;
  return entry.read(guildId);
}

/**
 * État lisible par le site : groupes → champs, avec leur valeur effective et
 * la valeur par défaut (pour que la page signale ce qui est personnalisé).
 */
function getModuleState(guildId) {
  const groups = new Map();

  for (const entry of SETTINGS) {
    if (!groups.has(entry.group)) {
      groups.set(entry.group, {
        id: entry.group,
        label: GROUP_LABELS[entry.group] ?? entry.group,
        fields: []
      });
    }

    groups.get(entry.group).fields.push({
      key: entry.key,
      label: entry.label,
      type: entry.type,
      hint: entry.hint ?? '',
      unit: entry.unit ?? null,
      min: entry.min ?? null,
      max: entry.max ?? null,
      step: entry.step ?? null,
      value: entry.read(guildId),
      default: entry.default
    });
  }

  return {
    guildId: guildId || null,
    groups: [...groups.values()],
    canWrite: Boolean(config.dashboardToken)
  };
}

/**
 * Convertit une valeur reçue du site en valeur canonique du registre.
 * Retourne { ok: true, value } ou { ok: false, error }.
 */
function normalizeValue(entry, input) {
  if (entry.type === 'bool') {
    if (typeof input === 'boolean') return { ok: true, value: input };
    if (input === 'true') return { ok: true, value: true };
    if (input === 'false') return { ok: true, value: false };
    return { ok: false, error: `${entry.label} : booléen attendu.` };
  }

  if (entry.type === 'number') {
    const value = Number(input);
    if (!Number.isInteger(value)) return { ok: false, error: `${entry.label} : entier attendu.` };
    if (value < entry.min || value > entry.max) {
      return { ok: false, error: `${entry.label} : valeur hors bornes (${entry.min} à ${entry.max}).` };
    }
    return { ok: true, value };
  }

  // Salon : identifiant Discord, ou chaîne vide pour revenir au défaut.
  const text = String(input ?? '').trim();
  if (text === '') return { ok: true, value: '' };
  if (!CHANNEL_ID.test(text)) return { ok: false, error: `${entry.label} : identifiant de salon invalide.` };

  return { ok: true, value: text };
}

/**
 * Valide un lot de réglages. Les clés inconnues sont refusées plutôt
 * qu'ignorées : une faute de frappe ne doit pas passer pour un succès.
 */
function validateModules(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: 'Corps attendu : objet JSON de réglages.' };
  }

  const keys = Object.keys(input);
  if (!keys.length) return { ok: false, error: 'Aucun réglage fourni.' };

  const patch = {};

  for (const key of keys) {
    const entry = BY_KEY.get(key);
    if (!entry) return { ok: false, error: `Réglage inconnu : ${key}.` };

    const checked = normalizeValue(entry, input[key]);
    if (!checked.ok) return { ok: false, error: checked.error };

    patch[key] = checked.value;
  }

  return { ok: true, patch };
}

/**
 * Enregistre un lot validé et retourne l'état relu depuis la base.
 */
function applyModules(guildId, patch) {
  if (!guildId) throw new Error('Aucun serveur configuré : `guildId` est vide.');

  for (const [key, value] of Object.entries(patch)) {
    const entry = BY_KEY.get(key);
    if (entry) entry.write(guildId, value);
  }

  return getModuleState(guildId);
}

module.exports = {
  SETTINGS,
  GROUP_LABELS,
  CHANNEL_ID,
  getModuleValue,
  getModuleState,
  validateModules,
  applyModules
};
