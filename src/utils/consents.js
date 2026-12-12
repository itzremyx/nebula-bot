const db = require('../utils/database');

const DOCUMENTS = {
  terms: { version: '1.0', label: 'Conditions d’utilisation', path: '/terms' },
  privacy: { version: '1.0', label: 'Politique de confidentialité', path: '/privacy' }
};

const DOCUMENT_KEYS = Object.keys(DOCUMENTS);

function isDocument(value) {
  return Object.prototype.hasOwnProperty.call(DOCUMENTS, String(value));
}

function consentState(userId, guildId) {
  const rows = guildId ? db.getConsents(userId).filter(row => row.guildId === guildId) : [];

  const documents = DOCUMENT_KEYS.map(key => {
    const row = rows.find(entry => entry.document === key);
    const current = DOCUMENTS[key];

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

function acceptDocument(userId, guildId, document) {
  if (!isDocument(document)) return null;

  const guild = db.getGuilds().find(entry => entry.guildId === guildId);
  if (!guild) return null;

  db.setConsent(userId, guildId, document, DOCUMENTS[document].version);
  return consentState(userId, guildId);
}

module.exports = { DOCUMENTS, DOCUMENT_KEYS, isDocument, consentState, acceptDocument };
