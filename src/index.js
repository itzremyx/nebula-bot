const { Client, GatewayIntentBits, Collection } = require('discord.js');
const fs = require('fs');
const path = require('path');
const config = require('./config');
const logger = require('./utils/logger');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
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

client.login(config.token).catch(err => {
  logger.error(`Impossible de se connecter à Discord : ${err.message}`);
  process.exit(1);
});
