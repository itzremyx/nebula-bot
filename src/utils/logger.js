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

function now() {
  return new Date().toISOString();
}

function append(file, level, message) {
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
