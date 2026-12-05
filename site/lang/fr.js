/**
 * Chaînes françaises.
 *
 * Même jeu de clés que `en.js`, à une ligne près : une clé manquante ici
 * retombe silencieusement sur l'anglais, ce que les tests refusent.
 */
(function () {
  'use strict';

  window.NEBULA_MESSAGES = window.NEBULA_MESSAGES || {};
  window.NEBULA_MESSAGES.fr = {
    /* --- habillage ------------------------------------------------------- */
    'nav.label': 'Navigation principale',
    'lang.label': 'Langue',
    'nav.groupBot': 'Le bot',
    'nav.groupDocs': 'Documents',
    'nav.groupAccount': 'Compte',
    'nav.overview': "Vue d'ensemble",
    'nav.logs': 'Journaux',
    'nav.levels': 'Niveaux',
    'nav.modules': 'Modules',
    'nav.account': 'Compte',
    'nav.terms': 'Conditions',
    'nav.privacy': 'Confidentialité',
    'nav.contact': 'Contact',
    'nav.updated': 'Dernière mise à jour : 3 décembre 2026',
    'brand.meta': 'Modération · Minecraft',

    /* --- accueil --------------------------------------------------------- */
    'index.title': 'Nebula — dossier de vérification',
    'index.desc': "Conditions d'utilisation, politique de confidentialité, journaux et réglages de niveaux du bot Discord Nebula.",
    'index.eyebrow': 'Dossier de vérification Discord',
    'index.h1': 'Nebula — bot de modération pour un serveur Minecraft',
    'index.lede':
      'Nebula modère un serveur Minecraft communautaire : avertissements, bannissements, ' +
      'tickets de support, suggestions, attribution de rôles et progression XP. Cette page ' +
      'rassemble les documents et les données que Discord s’attend à trouver avant ' +
      'd’approuver un bot public.',
    'index.brief1': 'Application privée, limitée aux serveurs où elle est explicitement invitée.',
    'index.brief2': 'Aucune publicité, aucune donnée transmise à des tiers.',
    'index.brief3': 'Base SQLite sur un seul hôte, sans historique de messages.',
    'index.brief4': "Les conditions et la politique de confidentialité sont accessibles publiquement ci-dessous.",
    'index.statCommands': 'commandes slash',
    'index.statTables': 'tables SQLite',
    'index.statTrackers': 'traceur ou régie publicitaire',
    'index.h2Contents': 'Ce que contient ce dossier',
    'index.termsTitle': "Conditions d'utilisation",
    'index.termsDesc': 'Usage du bot, comportement attendu, sanctions et résiliation.',
    'index.privacyTitle': 'Politique de confidentialité',
    'index.privacyDesc': 'Ce qui est réellement stocké, durées de conservation, droits RGPD.',
    'index.logsTitle': "Journaux d'exécution",
    'index.logsDesc': 'Les dernières lignes produites par le bot, filtrables par niveau.',
    'index.levelsTitle': 'Réglage des niveaux',
    'index.levelsDesc': 'Courbe XP, simulateur et paliers enregistrés directement en base.',
    'index.modulesTitle': 'Modules',
    'index.modulesDesc': 'Chaque réglage par serveur : progression, vocal, suggestions, accueil.',
    'index.accountTitle': 'Compte et consentements',
    'index.accountDesc': 'Rester connecté et enregistrer ton accord, serveur par serveur.',
    'index.h2Scope': 'Périmètre technique',
    'index.tableCaption': 'Ce que le bot lit et ce qu’il n’exige jamais',
    'index.thItem': 'Élément',
    'index.thStatus': 'État',
    'index.thDetail': 'Détail',
    'index.intents': 'Intents Discord',
    'index.history': 'Historique des messages',
    'index.historyStatus': 'Non lu',
    'index.historyDetail': 'Le contenu des messages n’est jamais stocké, hormis le gain d’XP.',
    'index.payments': 'Données de paiement',
    'index.paymentsStatus': 'Aucune',
    'index.paymentsDetail': 'Le bot est gratuit et ne traite aucun paiement.',
    'index.mojang': 'API Mojang',
    'index.mojangStatus': 'Conditionnelle',
    'index.mojangDetail': 'Appelée uniquement si le serveur tourne en mode <code>premium</code>.',
    'index.footnote':
      'Nebula est un projet communautaire non commercial. Les pages « Journaux », ' +
      '« Niveaux » et « Modules » ne joignent que le serveur du bot : chaque calcul et ' +
      'chaque aperçu se fait dans ton navigateur.',

    /* --- conditions ------------------------------------------------------ */
    'terms.title': "Conditions d'utilisation — Nebula",
    'terms.desc': "Conditions d'utilisation du bot Discord Nebula : usage, sanctions, responsabilité et résiliation.",
    'terms.eyebrow': 'Document juridique',
    'terms.h1': "Conditions d'utilisation",
    'terms.lede':
      "Ces conditions encadrent l'utilisation du bot Discord <strong>Nebula</strong>. En " +
      "ajoutant le bot à un serveur ou en utilisant l'une de ses commandes, tu acceptes " +
      'ce qui suit.',
    'terms.brief1': "Le bot est gratuit et fourni en l'état, sans garantie de disponibilité.",
    'terms.brief2': 'Tu restes responsable de l’usage que tu fais de tes commandes.',
    'terms.brief3': 'Les sanctions de modération sont décidées par le staff du serveur, pas par le bot.',
    'terms.brief4': 'Ce document peut évoluer ; la date en haut de page fait foi.',
    'terms.h2_1': '1. Objet',
    'terms.p_1a':
      'Nebula est un bot Discord destiné à la modération et à l’animation d’un serveur ' +
      'communautaire autour de Minecraft. Il fournit des commandes de modération ' +
      '(avertissements, exclusions, bannissements temporaires), un système de tickets de ' +
      'support, la collecte de suggestions, l’attribution automatique de rôles, une ' +
      'progression XP et la liaison d’un compte Minecraft.',
    'terms.p_1b':
      'Le bot est exploité par une personne physique, à titre non professionnel. Il n’est ' +
      'ni édité ni soutenu par Discord Inc.',
    'terms.h2_2': '2. Acceptation',
    'terms.p_2':
      'L’ajout du bot à un serveur vaut acceptation de ces conditions par la personne qui ' +
      'effectue l’ajout. L’usage d’une commande vaut acceptation par le membre qui ' +
      'l’exécute. Si tu n’acceptes pas ces conditions, retire le bot du serveur et ' +
      'n’utilise aucune de ses commandes.',
    'terms.h2_3': '3. Usage autorisé',
    'terms.p_3': 'Tu t’engages à utiliser Nebula conformément aux règles suivantes.',
    'terms.li_3a':
      'Respecter les <a href="https://discord.com/terms" rel="noopener">conditions ' +
      'd’utilisation de Discord</a> et ses <a href="https://discord.com/guidelines" ' +
      'rel="noopener">règles de la communauté</a>.',
    'terms.li_3b':
      'Ne pas tenter de contourner les permissions : les commandes de modération exigent ' +
      'les permissions Discord correspondantes.',
    'terms.li_3c': 'Ne pas utiliser le bot pour harceler, doxxer ou cibler une personne.',
    'terms.li_3d': 'Ne pas automatiser d’appels massifs aux commandes dans le but de saturer le service.',
    'terms.li_3e':
      'Ne pas exploiter le système de tickets, de suggestions ou de niveaux pour diffuser ' +
      'du contenu illicite.',
    'terms.h2_4': '4. Modération et sanctions',
    'terms.p_4a':
      'Nebula est un outil : il exécute les décisions prises par le staff du serveur. Un ' +
      'avertissement, un bannissement ou une exclusion prononcés via le bot relèvent de la ' +
      'responsabilité du serveur concerné et de son règlement interne, non de l’éditeur ' +
      'du bot.',
    'terms.p_4b':
      'Les données de modération enregistrées par le bot peuvent être consultées par le ' +
      'staff du serveur et conservées pour assurer la traçabilité des décisions. Voir la ' +
      '<a href="privacy.html">politique de confidentialité</a>.',
    'terms.h2_5': '5. Disponibilité',
    'terms.p_5':
      'Le bot est fourni « en l’état », sans garantie d’accessibilité, d’exactitude ou ' +
      'd’absence d’erreur. Il peut être interrompu à tout moment, notamment pour ' +
      'maintenance, mise à jour ou dépassement des limites imposées par Discord. Aucune ' +
      'indemnisation ne peut être réclamée à ce titre.',
    'terms.h2_6': '6. Limitation de responsabilité',
    'terms.p_6':
      'L’éditeur ne peut être tenu responsable des dommages directs ou indirects résultant ' +
      'de l’utilisation ou de l’impossibilité d’utiliser le bot, y compris la perte de ' +
      'données, l’indisponibilité du service ou les conséquences d’une décision de ' +
      'modération.',
    'terms.h2_7': '7. Résiliation',
    'terms.p_7':
      'L’éditeur peut retirer le bot d’un serveur, restreindre l’accès à ses commandes ou ' +
      'cesser le service, sans préavis, en cas de manquement à ces conditions ou d’usage ' +
      'abusif. L’utilisateur peut cesser l’usage à tout moment en retirant le bot du ' +
      'serveur.',
    'terms.h2_8': '8. Propriété intellectuelle',
    'terms.p_8':
      'Le code source de Nebula est distribué sous licence MIT. Le nom « Nebula », le thème ' +
      'visuel et les embeds du bot restent associés à leur auteur. Minecraft est une marque ' +
      'de Mojang Studios, sans lien avec ce projet.',
    'terms.h2_9': '9. Droit applicable',
    'terms.p_9':
      'Les présentes conditions sont soumises au droit français. En cas de litige, et à ' +
      'défaut de résolution amiable, les tribunaux français sont seuls compétents. Pour ' +
      'toute question, écris à <a href="mailto:swanndurand@ik.me">swanndurand@ik.me</a>.',
    'terms.h2_10': '10. Modification des conditions',
    'terms.p_10':
      'Ces conditions peuvent être mises à jour pour refléter une évolution du bot ou de la ' +
      'réglementation. La date de dernière mise à jour figure en haut de page. L’usage du ' +
      'bot après une modification vaut acceptation de la nouvelle version.',
    'legal.footnote':
      'Dernière mise à jour : 3 décembre 2026. Responsable du traitement : ' +
      '<code>h.a.t.i.n.g</code> — contact : ' +
      '<a href="mailto:swanndurand@ik.me">swanndurand@ik.me</a>.',
    'legal.footnoteGdpr':
      'Dernière mise à jour : 3 décembre 2026. Responsable du traitement : ' +
      '<code>h.a.t.i.n.g</code> — contact : ' +
      '<a href="mailto:swanndurand@ik.me">swanndurand@ik.me</a>. Droit applicable : ' +
      'français, RGPD.',

    /* --- confidentialité ------------------------------------------------- */
    'privacy.title': 'Politique de confidentialité — Nebula',
    'privacy.desc': 'Ce que le bot Discord Nebula enregistre réellement, pendant combien de temps, connexions sortantes et droits RGPD.',
    'privacy.eyebrow': 'Document juridique · RGPD',
    'privacy.h1': 'Politique de confidentialité',
    'privacy.lede':
      'Ce que le bot Discord <strong>Nebula</strong> enregistre, pourquoi, pendant combien ' +
      'de temps, et comment le faire supprimer. Chaque ligne des tableaux ci-dessous ' +
      'correspond à une table réellement créée par le bot.',
    'privacy.brief1': 'Aucun historique de messages n’est constitué ni conservé.',
    'privacy.brief2': 'Le contenu enregistré se limite aux raisons de modération, aux suggestions et aux liaisons Minecraft.',
    'privacy.brief3': 'Les données restent sur un seul serveur SQLite ; aucun sous-traitant analytique.',
    'privacy.brief4': 'Le contenu des messages est lu uniquement pour compter l’XP, sans être stocké.',
    'privacy.h2_1': '1. Responsable du traitement',
    'privacy.p_1':
      'Le responsable du traitement est l’exploitant du bot, joignable sous le pseudo ' +
      'Discord <code>h.a.t.i.n.g</code> et par courriel à ' +
      '<a href="mailto:swanndurand@ik.me">swanndurand@ik.me</a>. Le bot relève du ' +
      'règlement général sur la protection des données (RGPD), et le droit applicable est ' +
      'le droit français.',
    'privacy.h2_2': '2. Données enregistrées',
    'privacy.p_2':
      'Nebula utilise une base SQLite locale (<code>data/nebula.sqlite</code>) contenant les ' +
      'tables ci-dessous. Les colonnes indiquées sont celles effectivement écrites, pas un ' +
      'schéma théorique.',
    'privacy.table1': 'Tables SQLite du bot et données associées',
    'privacy.thTable': 'Table',
    'privacy.thData': 'Données',
    'privacy.thPurpose': 'Finalité',
    'privacy.tWarnsData': 'ID du membre sanctionné, ID du modérateur, <span class="tag tag--warn">raison en texte libre</span>, horodatage, salon d’origine',
    'privacy.tWarnsUse': 'Suivi des avertissements et traçabilité des décisions',
    'privacy.tModData': 'ID du modérateur, type d’action, ID de la cible, date, <span class="tag tag--warn">raison en texte libre</span>',
    'privacy.tModUse': 'Statistiques de modération (<code>/stats-mod</code>) et consultation des dossiers (<code>/case</code>)',
    'privacy.tTicketsData': 'ID d’ouverture, catégorie, statut, date de création',
    'privacy.tTicketsUse': 'Suivi des tickets de support',
    'privacy.tSuggestionsData': 'ID de l’auteur, <span class="tag tag--warn">contenu de la suggestion</span>, statut',
    'privacy.tSuggestionsUse': 'Recueil et vote des suggestions de la communauté',
    'privacy.tXpData': 'ID du membre, ID du serveur, XP, niveau, date du dernier message comptabilisé',
    'privacy.tXpUse': 'Progression affichée par <code>/rank</code> et <code>/leaderboard</code>',
    'privacy.tLinksData': 'Pseudo Minecraft, UUID, statut de vérification, date de liaison',
    'privacy.tLinksUse': 'Association d’un compte Minecraft à un membre Discord',
    'privacy.tRolesData': 'ID du serveur, ID du rôle, libellé du bouton',
    'privacy.tRolesUse': 'Panneau de rôles libre-service',
    'privacy.tSettingsData': 'ID du serveur, salons configurés, rôles staff',
    'privacy.tSettingsUse': 'Configuration du bot par serveur',
    'privacy.tFeaturesData': 'ID du serveur, nom de l’option, valeur',
    'privacy.tFeaturesUse': 'Activation ou désactivation des modules',
    'privacy.tTicketMsgData': '<span class="tag tag--ok">Vide</span>',
    'privacy.tTicketMsgUse': 'Déclarée par le schéma, jamais alimentée par le bot',
    'privacy.tWebUsersData': 'Pseudo, <span class="tag tag--warn">empreinte scrypt du mot de passe et sel</span>, date de création, dernière connexion',
    'privacy.tWebUsersUse': 'Compte sur ce site, rattaché à ton identité Discord par <code>/site-link</code>',
    'privacy.tWebSessionsData': 'Empreinte du jeton de session, identifiant du compte, dates de dernière activité et d’expiration',
    'privacy.tWebSessionsUse': 'Te garder connecté sans jamais stocker le contenu du cookie',
    'privacy.tWebLinkCodesData': 'Code à usage unique, identifiant du compte, date d’expiration',
    'privacy.tWebLinkCodesUse': 'Preuve de ton identité Discord à l’inscription ; le code est consommé puis supprimé',
    'privacy.tConsentsData': 'Identifiant du compte et du serveur, document, <span class="tag tag--ok">version</span>, date d’acceptation',
    'privacy.tConsentsUse': 'Conservation de ton acceptation des conditions et de la politique, serveur par serveur',
    'privacy.tGuildsData': 'Identifiant et nom du serveur, date de dernière activité',
    'privacy.tGuildsUse': 'Liste des serveurs partagés avec le bot sur la page de compte',
    'privacy.noteTitle': 'Ce qui n’est jamais enregistré',
    'privacy.noteBody':
      'Le contenu de tes messages Discord, tes pièces jointes, ta liste d’amis, tes ' +
      'messages privés, ton adresse IP ou ton adresse électronique. Le bot ne constitue pas ' +
      'd’historique de conversation : le texte des messages est lu en mémoire pour ' +
      'attribuer l’XP, puis oublié.',
    'privacy.h2_3': '3. Base légale',
    'privacy.li_3a':
      '<strong>Exécution du service</strong> (article 6.1.b du RGPD) : progression XP, ' +
      'rôles, tickets et suggestions, qui ne fonctionnent pas sans les identifiants ' +
      'concernés.',
    'privacy.li_3b':
      '<strong>Intérêt légitime</strong> (article 6.1.f) : tenue du registre des sanctions, ' +
      'nécessaire à la sécurité et à la cohérence de la modération.',
    'privacy.li_3c':
      '<strong>Consentement</strong> (article 6.1.a) : liaison d’un compte Minecraft ; le ' +
      'membre choisit de la demander, et peut la retirer avec <code>/unlink</code>.',
    'privacy.h2_4': '4. Durées de conservation',
    'privacy.thItem': 'Donnée',
    'privacy.thRetention': 'Conservation',
    'privacy.rTranscripts': 'Transcripts de tickets (HTML)',
    'privacy.rTranscriptsValue': '30 jours, puis suppression automatique au démarrage du bot',
    'privacy.rWarns': 'Avertissements et actions de modération',
    'privacy.rWarnsValue': 'Jusqu’à leur retrait par le staff (<code>/clearwarns</code>) ou la suppression du serveur',
    'privacy.rXp': 'Progression XP',
    'privacy.rXpValue': 'Jusqu’à la suppression du serveur ou la réinitialisation demandée',
    'privacy.rLinks': 'Liaisons Minecraft',
    'privacy.rLinksValue': 'Jusqu’à <code>/unlink</code> ou au rejet d’une demande en attente',
    'privacy.rSuggestions': 'Suggestions',
    'privacy.rSuggestionsValue': 'Tant que le message de suggestion existe sur le serveur',
    'privacy.rWebSessions': 'Sessions du site',
    'privacy.rWebSessionsValue': '180 jours, puis suppression ; la déconnexion les supprime immédiatement',
    'privacy.rLinkCodes': 'Codes de liaison',
    'privacy.rLinkCodesValue': 'Quelques minutes, et supprimés dès la création du compte',
    'privacy.rConsents': 'Consentements',
    'privacy.rConsentsValue': 'Tant que le compte existe ; une nouvelle version de document redemande l’accord sans effacer l’historique',
    'privacy.p_4':
      'La durée de conservation des transcripts est fixée par la valeur ' +
      '<code>transcriptRetentionDays</code> du fichier de configuration, réglée à ' +
      '<strong>30 jours</strong> par défaut. Les fichiers plus anciens sont purgés à chaque ' +
      'démarrage.',
    'privacy.h2_5': '5. Destinataires',
    'privacy.p_5':
      'Les données ne sont ni vendues, ni louées, ni transmises à des fins publicitaires. ' +
      'Elles sont accessibles :',
    'privacy.li_5a': 'au staff du serveur, dans la limite de ses permissions Discord ;',
    'privacy.li_5b': 'à l’exploitant du bot, pour la maintenance technique ;',
    'privacy.li_5c': 'à Discord Inc., en tant que plateforme d’hébergement du service.',
    'privacy.h2_6': '6. Connexions sortantes',
    'privacy.p_6':
      'Le bot n’effectue que les appels réseau strictement nécessaires à son ' +
      'fonctionnement. Aucun traceur, aucune régie publicitaire, aucun service d’analyse ' +
      'd’audience n’est embarqué.',
    'privacy.table2': 'Services tiers contactés par le bot',
    'privacy.thService': 'Service',
    'privacy.thCondition': 'Condition',
    'privacy.thSent': 'Donnée transmise',
    'privacy.sDiscord': 'API Discord',
    'privacy.sDiscordCondition': 'Toujours',
    'privacy.sDiscordSent': 'Identifiants Discord nécessaires à l’exécution des commandes',
    'privacy.sMojang': 'API Mojang',
    'privacy.sMojangCondition': 'Uniquement si le serveur est en mode <code>premium</code>',
    'privacy.sMojangSent': 'Pseudo Minecraft, pour résoudre l’UUID officiel',
    'privacy.sCrafatar': 'Crafatar',
    'privacy.sCrafatarCondition': 'Uniquement pour un compte dont l’identité est prouvée',
    'privacy.sCrafatarSent': 'UUID Minecraft, pour afficher la tête du personnage',
    'privacy.p_6b':
      'En mode <code>cracked</code>, qui est le mode par défaut, l’API Mojang n’est jamais ' +
      'appelée : l’UUID est calculé localement à partir du pseudo.',
    'privacy.h2_7': '7. Hébergement et sécurité',
    'privacy.p_7a':
      'Le bot et sa base de données sont hébergés sur un serveur unique. L’accès à la base ' +
      'est restreint à l’exploitant. Les identifiants d’authentification du bot ne sont ' +
      'jamais publiés ni versionnés. Les fichiers de données et les transcripts sont exclus ' +
      'du dépôt Git.',
    'privacy.p_7b':
      'Aucun système n’étant infaillible, ces mesures réduisent le risque sans l’éliminer ' +
      'totalement. En cas d’incident affectant des données personnelles, l’exploitant ' +
      's’engage à en informer les personnes concernées dans les délais prévus par le RGPD.',
    'privacy.h2_8': '8. Compte du site et cookies',
    'privacy.cookieBody':
      'Le site se lit sans compte. Si tu en crées un avec <code>/site-link</code>, un seul cookie ' +
      'nommé <code>nebula_session</code> est déposé :',
    'privacy.thCookie': 'Cookie',
    'privacy.thCookieValue': 'Contenu',
    'privacy.thCookieLife': 'Durée',
    'privacy.thCookieFlags': 'Attributs',
    'privacy.sessCookieValue': 'Jeton de session opaque et sa signature HMAC, jamais le mot de passe',
    'privacy.sessCookieLife': '180 jours, renouvelés à chaque visite',
    'privacy.sessCookieFlags': '<code>HttpOnly</code>, <code>SameSite=Lax</code>, <code>Secure</code> en HTTPS',
    'privacy.cookieBody2':
      'Ce cookie te garde connecté d’une visite à l’autre. Il ne porte aucun identifiant publicitaire ' +
      'et n’est jamais transmis à un tiers. La déconnexion le supprime ainsi que sa session, et une ' +
      'session expirée est effacée de la base au démarrage suivant.',
    'privacy.consentBody':
      'Les consentements sont enregistrés par compte <em>et</em> par serveur : accepter les ' +
      'conditions sur un serveur ne vaut pas pour un autre. Chaque relevé conserve le document, sa ' +
      'version (actuellement <code>1.0</code>) et la date. Publier une nouvelle version rend ' +
      'l’acceptation précédente caduque sans l’effacer : le site redemande l’accord et garde ' +
      'l’historique.',
    'privacy.h2_9': '9. Tes droits',
    'privacy.p_8': 'Conformément aux articles 15 à 22 du RGPD, tu disposes des droits suivants :',
    'privacy.li_8a': '<strong>Accès</strong> : obtenir une copie des données te concernant.',
    'privacy.li_8b': '<strong>Rectification</strong> : corriger une donnée inexacte.',
    'privacy.li_8c': '<strong>Effacement</strong> : demander la suppression de tes données.',
    'privacy.li_8d': '<strong>Limitation</strong> : restreindre temporairement un traitement contesté.',
    'privacy.li_8e': '<strong>Opposition</strong> : t’opposer à un traitement fondé sur l’intérêt légitime.',
    'privacy.li_8f': '<strong>Portabilité</strong> : recevoir tes données dans un format lisible.',
    'privacy.p_8b':
      'Pour exercer ces droits, écris à ' +
      '<a href="mailto:swanndurand@ik.me">swanndurand@ik.me</a> en précisant ton ' +
      'identifiant Discord. Une réponse est apportée dans un délai maximal d’un mois. En cas ' +
      'de désaccord persistant, tu peux saisir la ' +
      '<a href="https://www.cnil.fr" rel="noopener">CNIL</a>.',
    'privacy.h2_10': '10. Suppression de tes données',
    'privacy.p_9': 'Plusieurs commandes permettent d’agir directement, sans passer par l’exploitant :',
    'privacy.li_9a': '<code>/unlink</code> — supprime la liaison entre ton compte Discord et ton pseudo Minecraft.',
    'privacy.li_9b': '<code>/clearwarns</code> — réservée au staff, efface les avertissements d’un membre.',
    'privacy.p_9b':
      'Pour une suppression complète (XP, suggestions, avertissements restants), adresse une ' +
      'demande par courriel. La suppression est effective sous 30 jours, sauf obligation ' +
      'légale de conservation.',
    'privacy.h2_11': '11. Mineurs',
    'privacy.p_10':
      'Discord exige un âge minimum de 13 ans, ou l’âge légal applicable dans ton pays. Le ' +
      'bot ne collecte pas sciemment de données au-delà de ce que décrit cette page. Si tu ' +
      'constates qu’un mineur a transmis des données personnelles inappropriées, ' +
      'signale-le à l’adresse de contact.',
    'privacy.h2_12': '12. Modification de cette politique',
    'privacy.p_11':
      'Cette politique peut être mise à jour pour suivre une évolution du bot ou de la ' +
      'réglementation. La date de dernière mise à jour figure en haut de page.',

    /* --- niveaux --------------------------------------------------------- */
    'levels.title': 'Réglage des niveaux — Nebula',
    'levels.desc': 'Courbe XP et paliers de rôles de Nebula, enregistrés directement dans la base du bot.',
    'levels.eyebrow': 'Configuration',
    'levels.h1': 'Niveaux et progression',
    'levels.lede':
      'La courbe XP de Nebula et les paliers de rôles. Le calcul suit la formule du bot : ' +
      '<code>25 \u00d7 (niveau \u2212 1)\u00b2</code>, plafonnée au niveau 100. Les réglages ' +
      'enregistrés passent directement en base : aucun fichier à modifier, aucun redémarrage.',
    'levels.brief1': 'Chaque message rapporte entre 15 et 25 XP, une fois par fenêtre de refroidissement.',
    'levels.brief2': 'Le vocal rapporte 2 XP par minute, doublés en partage d\u2019écran et triplés caméra allumée.',
    'levels.brief3': 'Les paliers enregistrés depuis cette page s’appliquent sans redémarrage.',
    'levels.brief4': 'La progression se désactive sans redémarrage, depuis <code>/setup</code>.',
    'levels.noteTitle': 'Qui peut enregistrer',
    'levels.noteBody':
      'Cette page écrit dans la base du bot. Il faut un compte du site relié à un membre du staff ' +
      'du serveur (permission <em>Gérer les salons</em>, administrateur, ou rôle listé dans ' +
      '<code>staffRoleIds</code>). Sans compte, la page reste une calculatrice : ' +
      '<a href="account.html">se connecter</a>.',
    'levels.h2Curve': 'Courbe',
    'levels.cooldown': 'Fenêtre de refroidissement',
    'levels.cooldownAria': 'Fenêtre de refroidissement en secondes',
    'levels.cooldownHint':
      'Un seul gain d’XP par membre et par fenêtre. Défaut du bot : <code>60</code> secondes.',
    'levels.tiersTitle': 'Paliers de rôles',
    'levels.tiersMeta': 'niveau \u2192 rôle',
    'levels.addTier': 'Ajouter un palier',
    'levels.reset': 'Réinitialiser',
    'levels.tiersHint': 'Clic droit sur un rôle, puis « Copier l’identifiant ».',
    'levels.levelAria': 'Niveau du palier',
    'levels.roleAria': 'Identifiant du rôle du palier',
    'levels.rolePlaceholder': 'ID du rôle',
    'levels.removeTier': 'Supprimer le palier',
    'levels.thLevel': 'Niveau',
    'levels.thXp': 'XP total',
    'levels.thMessages': 'Messages',
    'levels.thTime': 'Durée',
    'levels.thRole': 'ID du rôle',
    'levels.emptyTiers': 'Aucun palier : les récompenses de niveau sont désactivées.',
    'levels.invalidTiers': 'Aucun palier valide (niveau entre 2 et 100).',
    'levels.missingId': 'ID manquant',
    'levels.invalidId': 'ID invalide',
    'levels.h2Chart': 'XP nécessaire par niveau',
    'levels.chartCaption': 'XP total pour atteindre un niveau donné',
    'levels.chartAria': 'Courbe de l’XP total nécessaire par niveau',
    'levels.linear': 'Linéaire',
    'levels.log': 'Log',
    'levels.legendXp': '<span class="swatch"></span> XP cumulée',
    'levels.legendTier': '<span class="swatch swatch--muted"></span> palier configuré',
    'levels.h2Estimate': 'Estimation par palier',
    'levels.estimateBody':
      'Niveau, XP à accumuler et nombre de messages nécessaires, en supposant ' +
      '<strong>20 XP par message</strong> (le bot tire entre 15 et 25). La durée suppose ' +
      'un message utile par fenêtre.',
    'levels.tableCaption': 'Paliers configurés, calculés avec la fenêtre de refroidissement choisie',
    'levels.h2Save': 'Enregistrer dans le bot',
    'levels.saveHint':
      'L’enregistrement passe par la session du compte connecté et écrit dans la base du bot.',
    'levels.save': 'Enregistrer',
    'levels.accountLink': 'Compte',
    'levels.state': 'État',
    'levels.saveLoading': 'Chargement…',
    'levels.saveLoaded': 'Réglages chargés',
    'levels.saveSignIn': 'Connecte-toi en staff pour enregistrer',
    'levels.saveSignedIn': 'Connecté en tant que {user}',
    'levels.saveOffline': 'Serveur injoignable',
    'levels.saveNoRole': 'Aucun palier avec un ID valide',
    'levels.saveSending': 'Envoi…',
    'levels.saveDone': 'Enregistré',
    'levels.saveSkipped': 'Enregistré, {count} palier(s) incomplet(s) ignoré(s)',
    'levels.saveAuth': 'Non autorisé — staff uniquement',
    'levels.modeStaff': 'connecté en tant que {user}',
    'levels.modeToken': 'écriture activée',
    'levels.modeReadOnly': 'lecture seule',
    'levels.modeUnavailable': 'API indisponible',
    'levels.h2After': 'Après enregistrement',
    'levels.after1':
      'Le changement s’applique immédiatement : les rôles de palier sont attribués au prochain ' +
      'gain d’XP, sans redémarrage.',
    'levels.after2': 'Active la progression si besoin : <code>/setup</code> → « Progression XP ».',
    'levels.after3':
      'Vérifie l’attribution avec <code>/rank</code>, puis <code>/leaderboard</code> pour le ' +
      'classement du serveur.',
    'levels.footnote':
      'Les formules utilisées ici sont celles de <code>src/utils/levels.js</code> et ' +
      '<code>src/events/leveling.js</code>. Si la courbe change dans le code, elle change aussi ' +
      'sur cette page : c’est un calcul, pas une illustration.',

    /* --- journaux -------------------------------------------------------- */
    'logs.title': 'Journaux d’exécution — Nebula',
    'logs.desc': 'Dernières lignes produites par le bot Nebula, filtrables par niveau.',
    'logs.eyebrow': 'Diagnostic',
    'logs.h1': 'Journaux d’exécution',
    'logs.lede':
      'Les dernières lignes écrites par le bot, conservées localement. Rien n’est envoyé ' +
      'à l’extérieur : la page lit un export livré avec le site.',
    'logs.statTotal': 'lignes',
    'logs.statErrors': 'erreurs',
    'logs.statSpan': 'période',
    'logs.search': 'Chercher une ligne, une commande, un membre…',
    'logs.searchLabel': 'Chercher dans les journaux',
    'logs.copy': 'Copier les lignes visibles',
    'logs.copyButton': 'Copier',
    'logs.copied': 'Copié',
    'logs.failed': 'Échec',
    'logs.empty': 'Aucune ligne ne correspond à ces filtres.',
    'logs.count': 'lignes',
    'logs.countFmt': '{shown} / {total} lignes',
    'logs.h2': 'Entrées',
    'logs.brief1': 'Le bot lit <code>logs/bot.log</code> directement, rafraîchi toutes les 20 secondes.',
    'logs.brief2': 'Les identifiants de compte sont tronqués à quatre chiffres de chaque côté avant affichage.',
    'logs.brief3': 'Le filtrage et la recherche tournent dans ton navigateur.',
    'logs.noteTitle': 'Deux modes de lecture',
    'logs.noteBody':
      'Servie par le bot, cette page interroge <code>/api/logs</code> et suit le fichier en ' +
      'continu. Ouverte depuis le disque, elle retombe sur l’export figé produit par ' +
      '<code>node site/build-logs.js</code> : même format, données arrêtées à la génération.',
    'logs.all': 'Tout',
    'logs.info': 'Info',
    'logs.warn': 'Avertissement',
    'logs.error': 'Erreur',
    'logs.refresh': 'Actualiser',
    'logs.clearButton': 'Vider les journaux',
    'logs.clearConfirm': 'Supprimer toutes les lignes de logs/bot.log ? Cette action est définitive.',
    'logs.clearDone': 'Journaux vidés',
    'logs.clearFail': 'Échec de la purge',
    'logs.filterAria': 'Filtrer par niveau',
    'logs.loading': 'Chargement de l’export…',
    'logs.exportMissing': 'Export introuvable. Lance <code>node site/build-logs.js</code>.',
    'logs.liveStamp': 'Lecture du {time}',
    'logs.exportStamp': 'Export du {time}',
    'logs.unavailable': 'Journal momentanément indisponible',
    'logs.footnote':
      '<span id="generated">—</span> — Source : <code>logs/bot.log</code>. Le fichier n’est pas ' +
      'versionné ; il reste sur la machine qui héberge le bot.',

    /* --- modules --------------------------------------------------------- */
    'modules.title': 'Modules — Nebula',
    'modules.desc': 'Réglages Nebula par serveur : progression, vocal, suggestions et accueil.',
    'modules.eyebrow': 'Configuration',
    'modules.h1': 'Modules',
    'modules.lede':
      'Chaque réglage qui demande une valeur, regroupé par module. Les valeurs sont ' +
      'stockées par serveur et s’appliquent aussitôt, sans redémarrage.',
    'modules.brief1': 'Un champ par valeur : interrupteur, nombre ou identifiant de salon.',
    'modules.brief2': 'Les réglages vont dans la base du bot, serveur par serveur.',
    'modules.brief3': 'Rien ne s’applique avant l’enregistrement.',
    'modules.noteTitle': 'Qui peut enregistrer',
    'modules.noteBody':
      'La lecture est ouverte à qui peut joindre le site. L’enregistrement demande un compte du ' +
      'site rattaché à un membre du staff du serveur (permission <em>Gérer les salons</em>, ' +
      'administrateur, ou un rôle listé dans <code>staffRoleIds</code>). Sans compte, la page ' +
      'reste en lecture seule : <a href="account.html">se connecter</a>.',
    'modules.save': 'Enregistrer',
    'modules.reload': 'Recharger',
    'modules.saved': 'Enregistré',
    'modules.saving': 'Envoi…',
    'modules.unavailable': 'API indisponible',
    'modules.offline': 'Serveur injoignable',
    'modules.invalid': 'Une valeur est hors bornes',
    'modules.guild': 'Serveur',
    'modules.guildAria': 'Serveur à configurer',
    'modules.accountLink': 'Compte',
    'modules.noGuild': 'Aucun serveur connu',
    'modules.noGroups': 'Aucun réglage à afficher.',
    'modules.groupMeta': '{count} réglages',
    'modules.groupMetaOne': '{count} réglage',
    'modules.signedInAs': 'Connecté en tant que {user}',
    'modules.guest': 'Non connecté',
    'modules.saveSignedIn': 'Connecté en tant que {user}',
    'modules.saveSignIn': 'Connecte-toi en staff pour enregistrer',
    'modules.saveAuth': 'Non autorisé — staff uniquement',
    'modules.defaultHint': 'Défaut : {value}',
    'modules.emptyChannel': 'Non configuré',
    'modules.channelHint': 'Clic droit sur le salon → Copier l’identifiant.',
    'modules.h2After': 'Après l’enregistrement',
    'modules.after1': 'Les valeurs sont lues à la commande suivante : rien à redémarrer, aucun fichier à modifier.',
    'modules.after2':
      'La progression et son refroidissement apparaissent aussi sur la page ' +
      '<a href="levels.html">niveaux</a>, qui écrit les mêmes réglages.',
    'modules.after3':
      'Les mêmes interrupteurs existent dans Discord via <code>/setup</code>, pour qui les préfère là-bas.',
    'modules.footnote':
      'La liste des champs vient de <code>src/utils/modules.js</code> : c’est le registre du bot, ' +
      'pas une copie. Un réglage ajouté au code apparaît ici sans toucher cette page.',
    'modules.group.progression': 'Progression',
    'modules.group.vocal': 'Vocal',
    'modules.group.suggestions': 'Suggestions',
    'modules.group.accueil': 'Salons et accueil',
    'modules.modeStaff': 'session staff',
    'modules.modeReadOnly': 'lecture seule',
    'modules.modeUnavailable': 'API indisponible',

    /* --- compte ---------------------------------------------------------- */
    'account.title': 'Compte — Nebula',
    'account.desc': "Connecte-toi pour enregistrer ton acceptation des conditions et de la politique de confidentialité, serveur par serveur.",
    'account.eyebrow': 'Compte',
    'account.h1': 'Compte et consentements',
    'account.lede':
      'Le site te garde connecté. Ton acceptation des conditions et de la politique de ' +
      'confidentialité est enregistrée par serveur : chaque serveur partagé avec le bot a ' +
      'son propre relevé.',
    'account.noteTitle': 'Un code, un compte',
    'account.noteBody':
      'Lance <code>/site-link</code> sur Discord pour obtenir un code à usage unique, puis ' +
      'crée ton compte ici. Le compte est lié à ton identité Discord : il ne peut pas être ' +
      'créé deux fois.',
    'account.signup': 'Créer un compte',
    'account.signin': 'Se connecter',
    'account.username': 'Pseudo',
    'account.password': 'Mot de passe',
    'account.code': 'Code de liaison',
    'account.codeHint': 'Donné par <code>/site-link</code>, valable quelques minutes.',
    'account.passwordHint': 'Au moins 10 caractères.',
    'account.submitSignup': 'Créer le compte',
    'account.submitSignin': 'Se connecter',
    'account.signout': 'Se déconnecter',
    'account.signedInAs': 'Connecté en tant que',
    'account.servers': 'Tes serveurs',
    'account.noServers': 'Aucun serveur connu : invite le bot, puis recharge.',
    'account.consents': 'Documents',
    'account.accepted': 'Accepté',
    'account.pending': 'En attente',
    'account.accept': 'Accepter',
    'account.accepting': 'Envoi…',
    'account.privacyNote': 'La date d’acceptation est enregistrée par document et par serveur, avec la version du document.',
    'account.errCredentials': 'Pseudo ou mot de passe incorrect.',
    'account.errCode': 'Ce code est invalide ou a expiré.',
    'account.errExists': 'Ce compte Discord a déjà un compte.',
    'account.errTaken': 'Ce pseudo est déjà pris.',
    'account.errShort': 'Le mot de passe doit faire au moins 10 caractères.',
    'account.errUsername': '3 à 32 caractères : lettres, chiffres, point, tiret, tiret bas.',
    'account.errTooMany': 'Trop de tentatives. Attends quelques minutes puis réessaie.',
    'account.errGeneric': 'Une erreur est survenue. Réessaie.',
    'account.errUnavailable': 'Les comptes sont désactivés sur cette instance.',
    'account.okSignup': 'Compte créé. Tu restes connecté.',
    'account.okSignin': 'Connecté.',
    'account.okSignout': 'Déconnecté.',
    'account.okConsent': 'Acceptation enregistrée.',
    'account.h2Session': 'Session',
    'account.h2Forms': 'Se connecter ou créer un compte',
    'account.guildAria': 'Serveur dont lire les consentements',
    'account.formAria': 'Connexion ou création de compte',
    'account.codePlaceholder': 'ABC123',
    'account.modeSignin': 'connexion',
    'account.modeSignup': 'nouveau compte',
    'account.working': 'Envoi…',
    'account.update': 'Mettre à jour',
    'account.errSignedOut': 'Reconnecte-toi.',
    'account.errOffline': 'Serveur injoignable',
    'account.acceptedOn': 'Accepté v{version} le {date}',
    'account.pendingVersion': 'En attente (v{version})',
    'account.doc.terms': 'Conditions d’utilisation',
    'account.doc.privacy': 'Politique de confidentialité',
    'account.footnote':
      'Le compte ne stocke qu’un pseudo, un condensat de mot de passe et ton identifiant Discord. ' +
      'Rien d’autre n’est lu sur tes serveurs, et <a href="privacy.html">la politique de ' +
      'confidentialité</a> dit ce qui est conservé.',
    'access.h2': 'Accès au tableau de bord',
    'access.intro':
      'Donne à un autre compte un accès en lecture seule, ou en lecture et écriture sur les réglages ' +
      'de ce serveur. L’accès est lié à un identifiant de compte Discord.',
    'access.idLabel': 'Identifiant du compte Discord',
    'access.idPlaceholder': '000000000000000000',
    'access.idHint':
      'Clic droit sur le membre, puis « Copier l’identifiant » (mode développeur). Chiffres uniquement.',
    'access.levelLabel': 'Niveau',
    'access.levelRead': 'Lecture seule',
    'access.levelWrite': 'Lecture et écriture',
    'access.grant': 'Accorder l’accès',
    'access.remove': 'Retirer',
    'access.none': 'Aucun accès accordé pour le moment.',
    'access.owner': 'Propriétaire : accès complet partout',
    'access.ok': 'Accès enregistré.',
    'access.okRemoved': 'Accès retiré.',
    'access.errInvalid': 'Saisis un identifiant de compte Discord : 17 à 20 chiffres.',
    'access.errOwner': 'Ce compte est propriétaire : son accès vient du fichier de configuration.',
    'access.errForbidden': 'Seul un propriétaire peut modifier les accès.'
  };
})();
