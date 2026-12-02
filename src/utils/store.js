const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const FILE_PATH = path.join(DATA_DIR, 'warns.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

let data = {};
try {
  data = JSON.parse(fs.readFileSync(FILE_PATH, 'utf8'));
} catch (err) {
  data = {};
}

function save() {
  fs.writeFileSync(FILE_PATH, JSON.stringify(data, null, 2));
}

module.exports = {
  /**
   * Ajoute un avertissement à un utilisateur sur un serveur.
   */
  add(guildId, userId, entry) {
    if (!data[guildId]) data[guildId] = {};
    if (!data[guildId][userId]) data[guildId][userId] = [];
    data[guildId][userId].push(entry);
    save();
  },
  /**
   * Retourne la liste des avertissements d'un utilisateur sur un serveur.
   */
  list(guildId, userId) {
    return (data[guildId] && data[guildId][userId]) || [];
  },
  /**
   * Efface tous les avertissements d'un utilisateur sur un serveur.
   */
  clear(guildId, userId) {
    if (data[guildId] && data[guildId][userId]) {
      data[guildId][userId] = [];
      save();
    }
  },
  /**
   * Supprime un avertissement précis par son identifiant.
   */
  remove(guildId, userId, warnId) {
    if (data[guildId] && data[guildId][userId]) {
      data[guildId][userId] = data[guildId][userId].filter(w => w.id !== warnId);
      save();
    }
  },
  /**
   * Retourne tous les avertissements d'un serveur.
   */
  getAll(guildId) {
    return data[guildId] || {};
  }
};
