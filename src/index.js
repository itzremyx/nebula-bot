const { Client, GatewayIntentBits, Collection } = require('discord.js');
const fs = require('fs');
const path = require('path');
const config = require('./config');
const logger = require('./utils/logger');
const { validateConfig } = require('./utils/configCheck');
const { installProcessHandlers } = require('./utils/process');

const problems = validateConfig(config);
if (problems.length) {
  for (const problem of problems) logger.error(`[FATAL] ${problem}`);
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates
  ]
});

client.commands = new Collection();

function loadDirectory(dir, category) {
  if (!fs.existsSync(dir)) return;

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      loadDirectory(full, category);
      continue;
    }

    if (!entry.name.endsWith('.js')) continue;

    const mod = require(full);

    if (category === 'commands' && mod.data && mod.execute) {

      if (!mod.category) mod.category = path.basename(dir);
      client.commands.set(mod.data.name, mod);
      logger.info(`Commande chargée : ${mod.data.name}`);
    } else if (category === 'events' && mod.name && mod.execute) {
      if (mod.once) {
        client.once(mod.name, (...args) => mod.execute(...args));
      } else {
        client.on(mod.name, (...args) => mod.execute(...args));
      }
      logger.info(`Événement chargé : ${mod.name}`);
    }
  }
}

loadDirectory(path.join(__dirname, 'commands'), 'commands');
loadDirectory(path.join(__dirname, 'events'), 'events');

installProcessHandlers({
  client,
  closeDatabase: require('./utils/database').close
});

try {
  require('./utils/levelSettings').loadPersistedLevelSettings(config.guildId);
} catch (err) {
  logger.error(`Réglages XP non rechargés : ${err.message}`);
}

const { backup } = require('../scripts/backup');

const BACKUP_INTERVAL_MS = 6 * 60 * 60 * 1000;
setInterval(() => {
  try {
    const { target, bytes } = backup();
    logger.info(`Sauvegarde automatique : ${path.basename(target)} (${(bytes / 1024).toFixed(0)} Ko)`);
  } catch (error) {
    logger.warn(`Sauvegarde automatique impossible : ${error.message}`);
  }
}, BACKUP_INTERVAL_MS).unref();

try {

  require('./web/server').startDashboard(client);
} catch (err) {
  logger.error(`Site public indisponible : ${err.message}`);
}

if (!config.token) {
  logger.error('[FATAL] Le token du bot est manquant dans src/config.js — site seul, Discord indisponible.');
  return;
}

client.login(config.token).catch(err => {
  logger.error(`Impossible de se connecter à Discord : ${err.message}`);
  process.exit(1);
});
