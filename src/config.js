// Configuration de Nebula (sans fichier .env)
// Remplace les valeurs ci-dessous par tes propres IDs et token

module.exports = {
  // ⚠️ À remplir avant le premier lancement
  token: '',          // Token du bot (Discord Developer Portal)
  clientId: '',       // ID de l'application (Client ID)
  guildId: '',        // ID de ton serveur Minecraft (GUILD_ID)

  // Salon de logs par défaut (optionnel, configurable aussi via /setup)
  modLogsChannelId: '',

  // Palette : ardoise neutre, une couleur par intention
  embedColor: 0x2b3038,      // ardoise, par défaut
  accentColor: 0x1f3a5f,     // bleu foncé : action, sélection, moment
  errorColor: 0xa8403f,      // rouge éteint
  successColor: 0x3f7d5c,    // vert éteint
  warningColor: 0xa8823c,    // ambre éteint

  // Chemins (relatifs à la racine du projet)
  logDir: 'logs',
  dbPath: 'data/nebula.sqlite',

  // Cooldowns (en ms)
  levelingCooldownMs: 60000, // 1 XP par minute max par utilisateur

  // --- Site public et API ---
  // Le bot sert lui-même le dossier site/ en HTTP : journaux en direct et
  // enregistrement des réglages XP. Port : SERVER_PORT puis PORT, sinon celui-ci.
  dashboardEnabled: true,
  dashboardPort: 25718,
  dashboardHost: '0.0.0.0',
  // Jeton exigé pour enregistrer les réglages depuis le site, envoyé en en-tête
  // `Authorization: Bearer …`. Vide = site en lecture seule. Ne jamais
  // versionner une valeur réelle : le dépôt est public.
  dashboardToken: '',

  // --- Comptes Minecraft ---
  // 'cracked' : serveur sans authentification Mojang (par défaut).
  //             L'API Mojang n'est PAS interrogée : impossible de prouver
  //             qu'un joueur possède un pseudo. L'UUID est calculé hors-ligne.
  // 'premium' : serveur avec authentification Mojang. Le pseudo est vérifié
  //             auprès de l'API, ce qui empêche d'usurper un pseudo existant.
  minecraftMode: 'cracked',

  // En mode cracké, un pseudo déjà réclamé par un autre membre doit être
  // validé par le staff avant d'être attribué. Passer à false pour laisser
  // le premier arrivé gagner sans validation (déconseillé).
  requireLinkApproval: true,

  // Salon où sont envoyées les demandes de liaison à valider (optionnel :
  // sans ID, le staff les consulte avec /link-review).
  linkReviewChannelId: '',

  // Rôles de récompense par palier de niveau.
  // L'ID du rôle se trouve via clic droit sur le rôle → « Copier l'identifiant ».
  // Laisse le tableau vide pour désactiver les récompenses.
  levelRoles: [
    // { level: 5,  roleId: '123456789012345678' },
    // { level: 10, roleId: '123456789012345678' },
    // { level: 20, roleId: '123456789012345678' }
  ],

  // Rôles considérés comme staff, en plus des permissions Discord
  // (Administrateur / Gérer les salons). On se base sur des IDs et non sur
  // les noms de rôles, qui peuvent être renommés ou trompeurs.
  staffRoleIds: [
    // '123456789012345678'
  ],

  // Nombre maximum de messages supprimables avec /purge
  maxPurgeCount: 100,

  // Durée de conservation des transcripts de tickets (jours).
  // Les fichiers plus anciens sont purgés au démarrage du bot.
  transcriptRetentionDays: 30
};

if (!module.exports.token) {
  console.error('[FATAL] Le token du bot est manquant dans src/config.js');
  process.exit(1);
}

if (!module.exports.guildId) {
  console.error('[FATAL] Le GUILD_ID est manquant dans src/config.js');
  process.exit(1);
}
