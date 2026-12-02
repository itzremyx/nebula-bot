// Configuration de Nebula (sans fichier .env)
// Remplace les valeurs ci-dessous par tes propres IDs et token

module.exports = {
  // ⚠️ À remplir avant le premier lancement
  token: '',          // Token du bot (Discord Developer Portal)
  clientId: '',       // ID de l'application (Client ID)
  guildId: '',        // ID de ton serveur Minecraft (GUILD_ID)

  // Salon de logs par défaut (optionnel, configurable aussi via /setup)
  modLogsChannelId: '',

  // Thème galaxie
  embedColor: 0x6b21a8,      // violette galaxie
  errorColor: 0xdc2626,      // rouge
  successColor: 0x16a34a,    // vert
  warningColor: 0xf59e0b,    // orange

  // Émojis thème galaxie
  EMOJIS: {
    star: '✨',
    planet: '🪐',
    meteor: '☄️',
    galaxy: '🌌',
    warn: '⚠️',
    success: '✅',
    info: 'ℹ️',
    error: '❌'
  },

  // Chemins
  logDir: 'logs',
  dbPath: 'data/nebula.sqlite',

  // Cooldowns (en ms)
  levelingCooldownMs: 60000, // 1 XP par minute max par utilisateur

  // Rôles de récompense par palier de niveau.
  // L'ID du rôle se trouve via clic droit sur le rôle → « Copier l'identifiant ».
  // Laisse le tableau vide pour désactiver les récompenses.
  levelRoles: [
    // { level: 5,  roleId: '123456789012345678' },
    // { level: 10, roleId: '123456789012345678' },
    // { level: 20, roleId: '123456789012345678' }
  ],

  // Purge max
  maxPurgeCount: 100,

  // Intents Discord requis
  intents: [
    'Guilds',
    'GuildMembers',
    'GuildMessages',
    'MessageContent',
    'GuildMessageReactions'
  ]
};

if (!module.exports.token) {
  console.error('[FATAL] Le token du bot est manquant dans src/config.js');
  process.exit(1);
}

if (!module.exports.guildId) {
  console.error('[FATAL] Le GUILD_ID est manquant dans src/config.js');
  process.exit(1);
}
