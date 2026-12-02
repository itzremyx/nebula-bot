const { Routes, REST, ActivityType } = require('discord.js');
const config = require('../config');
const logger = require('../utils/logger');

module.exports = {
  name: 'ready',
  once: true,
  async execute(client) {
    logger.info(`Connecté en tant que ${client.user.tag} (${client.user.id})`);
    logger.info(`Serveur surveillé : ${client.guilds.cache.size}`);

    client.user.setActivity('🌌 La galaxie de Minecraft', { type: ActivityType.Watching });

    const commands = [];
    for (const command of client.commands.values()) {
      commands.push(command.data.toJSON());
    }

    const rest = new REST({ version: '10' }).setToken(config.token);

    try {
      logger.info(`Enregistrement de ${commands.length} commande(s) slash...`);
      await rest.put(
        Routes.applicationGuildCommands(config.clientId, config.guildId),
        { body: commands }
      );
      logger.info('Commandes slash enregistrées avec succès.');
    } catch (error) {
      logger.error(`Échec de l'enregistrement des commandes : ${error.message}`);
    }
  }
};
