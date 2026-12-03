/**
 * Handlers de robustesse du process.
 *
 * Sans eux, une promesse rejetée (API Discord en erreur, DM fermés, salon
 * supprimé…) termine le process sans laisser de trace exploitable.
 *
 * Isolé d'`index.js` pour être testable sans connexion Discord.
 */
const logger = require('./logger');

const SIGNALS = ['SIGINT', 'SIGTERM'];

/**
 * Installe les handlers et retourne une fonction de désinstallation
 * (utile pour les tests).
 *
 * @param {object} options
 * @param {{ destroy: Function }} [options.client] Client Discord à fermer.
 * @param {Function} [options.closeDatabase] Fermeture de la base.
 * @param {Function} [options.exit] Remplacement de process.exit (tests).
 */
function installProcessHandlers({ client, closeDatabase, exit = code => process.exit(code) } = {}) {
  let shuttingDown = false;

  async function shutdown(reason, code = 0) {
    if (shuttingDown) return;
    shuttingDown = true;

    logger.info(`Arrêt demandé (${reason})…`);

    try {
      await client?.destroy?.();
    } catch (err) {
      logger.warn(`Fermeture du client Discord impossible : ${err.message}`);
    }

    try {
      closeDatabase?.();
    } catch (err) {
      logger.warn(`Fermeture de la base impossible : ${err.message}`);
    }

    logger.info('Arrêt terminé.');
    exit(code);
  }

  const onRejection = (reason) => {
    const message = reason instanceof Error ? (reason.stack ?? reason.message) : String(reason);
    logger.error(`Promesse rejetée non gérée : ${message}`);
  };

  const onException = (err) => {
    logger.error(`Exception non gérée : ${err?.stack ?? err?.message ?? err}`);
    // Le process est dans un état douteux : on s'arrête proprement pour
    // laisser le gestionnaire de process (pm2, systemd…) relancer.
    shutdown('uncaughtException', 1);
  };

  const signalHandlers = SIGNALS.map(signal => [signal, () => shutdown(signal)]);

  process.on('unhandledRejection', onRejection);
  process.on('uncaughtException', onException);
  for (const [signal, handler] of signalHandlers) process.on(signal, handler);

  return function uninstall() {
    process.off('unhandledRejection', onRejection);
    process.off('uncaughtException', onException);
    for (const [signal, handler] of signalHandlers) process.off(signal, handler);
  };
}

module.exports = { installProcessHandlers, SIGNALS };
