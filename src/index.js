const { Client, GatewayIntentBits, Collection } = require('discord.js');
const fs = require('fs');
const path = require('path');
const config = require('./config');
const logger = require('./utils/logger');
const { installProcessHandlers } = require('./utils/process');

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

/**
 * Charge récursivement les commandes et les événements depuis un dossier.
 * category : 'commands' | 'events'
 */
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
      // Le dossier d'origine sert de catégorie par défaut (utilisé par /help)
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

// Handlers de robustesse : promesses rejetées, exceptions, arrêt propre
// (SIGINT / SIGTERM). Isolés dans un utilitaire pour être testables.
installProcessHandlers({
  client,
  closeDatabase: require('./utils/database').close
});

// Réglages XP enregistrés (page « Niveaux » du site, /setup) : ils prennent le
// pas sur src/config.js pour l'attribution des rôles dès le démarrage.
try {
  require('./utils/levelSettings').loadPersistedLevelSettings(config.guildId);
} catch (err) {
  logger.error(`Réglages XP non rechargés : ${err.message}`);
}

// Site public + API (journaux, réglages XP). Une panne du serveur HTTP ne doit
// jamais empêcher le bot de se connecter à Discord : tout est encapsulé.
// Il démarre avant la connexion Discord pour rester joignable sans jeton.
try {
  // Le client est transmis pour que le site vérifie, côté Discord, que le
  // compte connecté est bien staff du serveur dont il modifie les réglages.
  require('./web/server').startDashboard(client);
} catch (err) {
  logger.error(`Site public indisponible : ${err.message}`);
}

// Sans jeton, le site et l'API restent en ligne (le bot, lui, ne peut pas se
// connecter) : le process ne sort pas, sinon le site tombe avec lui.
if (!config.token) {
  logger.error('[FATAL] Le token du bot est manquant dans src/config.js — site seul, Discord indisponible.');
  return;
}

if (!config.guildId) {
  logger.error('[FATAL] Le GUILD_ID est manquant dans src/config.js');
  process.exit(1);
}

client.login(config.token).catch(err => {
  logger.error(`Impossible de se connecter à Discord : ${err.message}`);
  process.exit(1);
});
