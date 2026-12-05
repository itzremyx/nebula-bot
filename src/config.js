// Configuration de Nebula (sans fichier .env)
//
// Ce fichier est VERSIONNÉ et le dépôt est PUBLIC : il ne contient que des
// valeurs vides. Mets tes vraies valeurs dans `src/config.local.js`, gitignoré,
// qui est fusionné par-dessus les valeurs par défaut ci-dessous. Un
// `git add -A` ou un « commit all » ne peut donc plus publier ton token.

const defaults = {
  // ⚠️ À remplir dans `src/config.local.js`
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
  // Dossier des sauvegardes de la base, écrites par `npm run backup`.
  backupDir: 'data/backups',

  // Cooldowns (en ms)
  levelingCooldownMs: 60000, // 1 XP par minute max par utilisateur

  // --- Site public et API ---
  // Le bot sert lui-même le dossier site/ en HTTP : journaux en direct et
  // enregistrement des réglages XP. Port : SERVER_PORT puis PORT, sinon celui-ci.
  dashboardEnabled: true,
  dashboardPort: 25718,
  dashboardHost: '0.0.0.0',
  // Jeton exigé pour enregistrer les réglages depuis le site, envoyé en en-tête
  // `Authorization: Bearer …`. Vide = site en lecture seule. À placer dans
  // `src/config.local.js`, jamais ici.
  dashboardToken: '',

  // Adresse publique du site, utilisée par `/site-link` pour donner le lien à
  // ouvrir. Vide = adresse déduite du port du tableau de bord.
  dashboardUrl: '',

  // Secret qui signe les cookies de session. Vide = `dashboardToken` fait
  // office de secret. Changer ce secret déconnecte toutes les sessions.
  sessionSecret: '',

  // `Secure` sur les cookies de session : posé automatiquement dès que la
  // requête arrive en HTTPS. Passer à true force l'attribut même en HTTP local
  // (utile derrière un proxy qui ne transmet pas `X-Forwarded-Proto`).
  dashboardSecureCookies: false,

  // Le bot est-il joignable seulement à travers un proxy (Cloudflare, proxy de
  // l'hébergeur) ? Laisser à false si le port est joignable directement : des
  // en-têtes comme `X-Forwarded-For` seraient alors falsifiables, et un
  // attaquant s'offrirait un budget d'inscription neuf à chaque essai. Passer
  // à true derrière un proxy : sinon les limites par IP comptent l'adresse du
  // proxy, donc celles de tout le site à la fois.
  trustProxy: false,

  // Durée de validité d'un code `/site-link` (minutes).
  linkCodeTtlMinutes: 10,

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
  staffRoleIds: [],

  // Comptes Discord qui administrent le site : accès complet en écriture sur
  // tous les serveurs, et droit d'accorder ou de retirer l'accès d'autres
  // comptes depuis la page « Compte ». Ce sont des identifiants de COMPTE
  // (clic droit sur un membre → « Copier l'identifiant »), à ne pas confondre
  // avec `staffRoleIds`, qui contient des identifiants de RÔLE.
  webOwnerIds: [],

  // Nombre maximum de messages supprimables avec /purge
  maxPurgeCount: 100,

  // Durée de conservation des transcripts de tickets (jours).
  // Les fichiers plus anciens sont purgés au démarrage du bot.
  transcriptRetentionDays: 30
};

// `src/config.local.js` porte les vraies valeurs (gitignoré). Absent, le bot
// démarre avec les valeurs par défaut : `src/index.js` signale alors le token
// manquant et le site reste servi en lecture seule.
// Les tests neutralisent cette lecture (NEBULA_TEST_CONFIG=1) pour rester
// hermétiques quand un fichier local existe sur la machine de développement.
function loadLocal() {
  if (process.env.NEBULA_TEST_CONFIG === '1') return {};

  try {
    return require('./config.local.js');
  } catch (error) {
    if (error.code === 'MODULE_NOT_FOUND' && /config\.local/.test(error.message)) return {};
    throw error;
  }
}

module.exports = { ...defaults, ...loadLocal() };

// Aucune vérification ici volontairement : `src/index.js` contrôle les valeurs
// manquantes au démarrage. Un `process.exit` dans ce fichier empêcherait le site
// public de tourner alors qu'il n'a pas besoin de Discord pour fonctionner.
