const { Routes, REST, ActivityType } = require('discord.js');
const config = require('../config');
const logger = require('../utils/logger');
const { pruneTranscripts } = require('../utils/transcript');
const { upsertGuild, pruneWebSessions, pruneCooldowns } = require('../utils/database');

module.exports = {
  name: 'ready',
  once: true,
  async execute(client) {
    logger.info(`Connecté en tant que ${client.user.tag} (${client.user.id})`);
    logger.info(`Serveur surveillé : ${client.guilds.cache.size}`);

    client.user.setActivity('Minecraft', { type: ActivityType.Watching });

    // Purge des vieux transcripts : sans ça `data/transcripts/` grossit sans fin.
    try {
      const removed = pruneTranscripts(config.transcriptRetentionDays ?? 30);
      if (removed) logger.info(`Nettoyage : ${removed} transcript(s) expiré(s) supprimé(s).`);
    } catch (err) {
      logger.warn(`Nettoyage des transcripts impossible : ${err.message}`);
    }

    // Le site liste les serveurs sans interroger Discord : on les enregistre
    // au démarrage. Les sessions échues sont purgées au passage.
    try {
      for (const guild of client.guilds.cache.values()) upsertGuild(guild.id, guild.name);
      const expired = pruneWebSessions();
      if (expired) logger.info(`Site : ${expired} session(s) expirée(s) purgée(s).`);

      // Les cooldowns ne sont lus que pour comparer un horodatage récent :
      // au-delà d'une semaine la ligne est morte et n'a plus d'effet.
      const pruned = pruneCooldowns();
      if (pruned.commands || pruned.messages) {
        logger.info(`Nettoyage : ${pruned.commands} cooldown(s) de commande et ${pruned.messages} de message purgés.`);
      }
    } catch (err) {
      logger.warn(`Enregistrement des serveurs impossible : ${err.message}`);
    }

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
