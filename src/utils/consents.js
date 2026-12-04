const db = require('../utils/database');

/**
 * Consentements aux documents légaux, serveur par serveur.
 *
 * Les pages /terms et /privacy sont liées par défaut depuis chaque serveur :
 * un membre qui les ouvre arrive avec `?guild=<id>`, et son accord est
 * enregistré pour ce serveur précis. Changer la version d'un document le rend
 * à nouveau à accepter, sans effacer l'accord précédent.
 */

// Toute modification du texte impose de changer la version : c'est elle qui
// décide si l'accord déjà donné reste valable.
const DOCUMENTS = {
  terms: { version: '1.0', label: 'Conditions d’utilisation', path: '/terms' },
  privacy: { version: '1.0', label: 'Politique de confidentialité', path: '/privacy' }
};

const DOCUMENT_KEYS = Object.keys(DOCUMENTS);

function isDocument(value) {
  return Object.prototype.hasOwnProperty.call(DOCUMENTS, String(value));
}

/**
 * État des consentements d'un compte pour un serveur.
 * Forme : { guildId, documents: [{ key, label, path, version, accepted, acceptedAt }], complete }
 */
function consentState(userId, guildId) {
  const rows = guildId ? db.getConsents(userId).filter(row => row.guildId === guildId) : [];

  const documents = DOCUMENT_KEYS.map(key => {
    const row = rows.find(entry => entry.document === key);
    const current = DOCUMENTS[key];
    // Un accord sur une version périmée ne compte pas : le texte a changé.
    const accepted = Boolean(row) && row.version === current.version;

    return {
      key,
      label: current.label,
      path: current.path,
      version: current.version,
      accepted,
      acceptedAt: accepted ? row.acceptedAt : null
    };
  });

  return {
    guildId: guildId ?? null,
    documents,
    complete: documents.every(document => document.accepted)
  };
}

/**
 * Enregistre l'accord d'un compte sur un document, pour un serveur.
 * Retourne l'état relu, ou null si le document ou le serveur sont inconnus.
 */
function acceptDocument(userId, guildId, document) {
  if (!isDocument(document)) return null;

  const guild = db.getGuilds().find(entry => entry.guildId === guildId);
  if (!guild) return null;

  db.setConsent(userId, guildId, document, DOCUMENTS[document].version);
  return consentState(userId, guildId);
}

module.exports = { DOCUMENTS, DOCUMENT_KEYS, isDocument, consentState, acceptDocument };
