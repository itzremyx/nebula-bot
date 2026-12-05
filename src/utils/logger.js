const fs = require('fs');
const path = require('path');
const config = require('../config');

// `config.logDir` est relatif à la racine du projet (ou absolu).
const LOG_DIR = path.resolve(__dirname, '..', '..', config.logDir || 'logs');
if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

const BOT_LOG = path.join(LOG_DIR, 'bot.log');
const MOD_LOG = path.join(LOG_DIR, 'moderation.log');

// Rotation : au-delà de cette taille, le fichier courant devient `.1` (un seul
// archivé conservé) et un fichier neuf est ouvert. Sans plafond, `bot.log`
// grossissait sans fin sur le disque du serveur. La rotation ne coûte qu'un
// `statSync` par ligne écrite.
const MAX_LOG_BYTES = 5 * 1024 * 1024;

function now() {
  return new Date().toISOString();
}

/**
 * Renomme `file` en `file.1` s'il dépasse le plafond. L'archivé précédent est
 * remplacé : deux fichiers par journal au maximum, sinon le disque se remplit
 * par les archives au lieu du journal.
 */
function rotateIfNeeded(file) {
  try {
    const { size } = fs.statSync(file);
    if (size < MAX_LOG_BYTES) return;
    fs.renameSync(file, `${file}.1`);
  } catch {
    // Fichier absent (première écriture) : rien à faire.
  }
}

function append(file, level, message) {
  rotateIfNeeded(file);
  fs.appendFileSync(file, `[${now()}] [${level}] ${message}\n`, 'utf8');
}

module.exports = {
  info(message) {
    const line = `[${now()}] [INFO] ${message}`;
    process.stdout.write(line + '\n');
    append(BOT_LOG, 'INFO', message);
  },
  warn(message) {
    const line = `[${now()}] [WARN] ${message}`;
    process.stderr.write(line + '\n');
    append(BOT_LOG, 'WARN', message);
  },
  error(message) {
    const line = `[${now()}] [ERROR] ${message}`;
    process.stderr.write(line + '\n');
    append(BOT_LOG, 'ERROR', message);
  },
  mod(message) {
    const line = `[${now()}] [MOD] ${message}`;
    process.stdout.write(line + '\n');
    append(MOD_LOG, 'MOD', message);
  }
};
