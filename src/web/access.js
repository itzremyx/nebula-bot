// Qui peut faire quoi sur le tableau de bord.
//
// Trois niveaux, du plus faible au plus fort :
//   'none'  — aucun accès aux réglages de ce serveur ;
//   'read'  — consultation des réglages, sans droit d'enregistrer ;
//   'write' — consultation et enregistrement.
//
// L'accès vient de deux sources :
//   1. les comptes listés dans `config.webOwnerIds` : accès `write` partout,
//      et droit de gérer les accès des autres ;
//   2. la table `web_access`, alimentée par ces mêmes propriétaires, qui donne
//      'read' ou 'write' sur un serveur précis.
// Un membre staff du serveur Discord garde l'accès `write` qu'il avait déjà :
// la permission Discord reste la référence, l'accès nominatif sert aux autres.

const config = require('../config');
const db = require('../utils/database');

const LEVELS = ['none', 'read', 'write'];

/**
 * Vrai si cet identifiant de compte est propriétaire du site.
 * Accepte un identifiant en nombre ou en chaîne (Discord renvoie souvent
 * l'un ou l'autre selon l'appel).
 */
function isWebOwner(userId) {
  if (!userId) return false;
  const owners = Array.isArray(config.webOwnerIds) ? config.webOwnerIds : [];
  return owners.some((id) => String(id) === String(userId));
}

/**
 * Accès nominatif enregistré en base pour ce compte et ce serveur.
 */
function storedLevel(userId, guildId) {
  if (!userId || !guildId) return 'none';
  const access = db.getWebAccess(guildId, userId);
  return access && LEVELS.includes(access.level) ? access.level : 'none';
}

/**
 * Niveau d'accès effectif d'un compte sur un serveur.
 * `staff` vaut true quand Discord confirme que le compte administre le serveur ;
 * l'appelant le calcule (il faut le client Discord), ce module ne l'interroge pas.
 */
function resolveLevel(userId, guildId, { staff = false } = {}) {
  if (!userId) return 'none';
  if (isWebOwner(userId)) return 'write';
  if (staff) return 'write';

  return storedLevel(userId, guildId);
}

/**
 * Vrai si ce niveau autorise l'enregistrement des réglages.
 */
function canWrite(level) {
  return level === 'write';
}

/**
 * Vrai si ce niveau autorise au moins la consultation.
 */
function canRead(level) {
  return level === 'read' || level === 'write';
}

/**
 * Accès enregistrés d'un serveur, enrichis du drapeau de propriété : les
 * propriétaires sont listés même sans ligne en base, pour que la page ne les
 * oublie pas.
 * Forme : [{ userId, level, grantedBy, grantedAt, owner }]
 */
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

/**
 * Valide un identifiant Discord de compte : uniquement des chiffres, longueur
 * d'un snowflake. Une saisie libre laisserait passer des espaces ou un
 * identifiant de rôle, que rien ne distinguerait ensuite.
 */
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
