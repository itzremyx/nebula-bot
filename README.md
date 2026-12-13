# Nebula

Bot Discord de modération pour un **serveur communautaire Minecraft** (un seul serveur).

## Modération
- `/warn @membre <raison>` — Avertit un membre
- `/timeout @membre <durée> [raison]` — Met un membre en timeout
- `/untimeout @membre [raison]` — Retire le timeout
- `/ban @membre [raison] [jours]` — Bannit un membre
- `/unban <id> [raison]` — Débannit un utilisateur par ID
- `/kick @membre [raison]` — Expulse un membre
- `/purge <nombre> [@membre]` — Supprime plusieurs messages (1-100, filtre membre optionnel)
- `/slowmode <secondes>` — Mode lent sur le salon actuel (0 = désactivé)
- `/addrole @membre @rôle` — Ajoute un rôle
- `/removerole @membre @rôle` — Retire un rôle
- `/warns @membre` — Liste les avertissements
- `/clearwarns @membre` — Efface tous les avertissements
- `/case <dossier>` ou `/case <@membre>` — Dossier de modération par numéro, ou 5 derniers dossiers d'un membre
- `/stats-mod [@membre]` — Statistiques de modération (30 jours)

## Tickets
- `/setup` → **Panel de tickets** : crée un menu avec boutons (Stuff, Joueurs, Partenariat, Autre)
- Quand un joueur clique, un salon privé est créé pour lui + le staff
- `/ticket-close` — ferme le ticket actuel, sauvegarde la transcription et supprime le salon après 5 secondes
- Les transcriptions sont conservées `transcriptRetentionDays` jours (30 par défaut) puis purgées au démarrage

## Bienvenue
- `/setup` → **Salon de bienvenue** : choisit le salon où les nouveaux membres sont accueillis avec un embed de bienvenue

## Suggestions
- `/setup` → **Salon de suggestions** : définit le salon pour `/suggest`
- `/suggest <suggestion>` — poste une suggestion avec boutons Accepter / Refuser / En attente (staff uniquement)
- Chaque suggestion porte aussi des boutons de vote **Pour / Contre** ouverts à tous les membres : le décompte est incrusté dans le libellé, recliquer sur son propre vote le retire, voter à l'opposé le remplace

## Auto-rôles
- `/setup` → **Auto-rôles** : ajoute ou retire un rôle de la liste auto-attribuable
- `/setup` → **Panel de rôles** : publie le menu où les membres obtiennent eux-mêmes ces rôles (boutons, ou menu déroulant au-delà de 25 rôles)
- Les auto-rôles sont aussi attribués **automatiquement à l'arrivée** d'un nouveau membre (les rôles placés au-dessus du bot sont ignorés)

## Système XP / Niveaux
- `/setup` → **Système XP** : active/désactive le système de niveaux
- `/rank [@membre]` — affiche le niveau et la progression XP d'un membre
- `/leaderboard [limite]` — classement XP du serveur
- Les membres gagnent de l'XP en discutant : entre 15 et 25 XP par message, une fois par minute
- Le cooldown des messages est stocké en base : un redémarrage du bot ne permet pas de récolter deux fois l'XP d'une même minute
- Le vocal rapporte aussi de l'XP : 2 XP par minute, avec des bonus cumulables
- Courbe `25 × (niveau − 1)²`, plafonnée au niveau 100 (`src/utils/levels.js`)
- Montée de niveau annoncée automatiquement dans le salon
- Des rôles de récompense peuvent être attribués par palier (voir `src/config.js`)

### Gestion staff de l'XP
| Commande | Effet |
|----------|-------|
| `/xp-give @membre <montant>` | ajoute (ou retire, si le montant est négatif) de l'XP ; le total ne descend pas sous `0` |
| `/xp-set @membre <valeur>` | fixe l'XP exact et recalcule le niveau |
| `/xp-reset @membre` | remet le membre à `0` et rappelle son ancienne valeur |

Réservées à `Gérer le serveur`, tracées dans le journal de modération et le salon de logs.

### XP vocal
Le membre doit rester connecté au moins une minute : entrer et sortir ne rapporte
rien. L'XP est versé par tranches d'une minute, donc un membre qui reste la
soirée reçoit son gain régulièrement sans avoir à quitter le salon.

| Situation | XP par minute |
|-----------|---------------|
| Connecté | `2` |
| Partage d'écran | `4` |
| Caméra allumée | `6` |

Le bonus ne s'applique qu'à partir du moment où le flux est activé : allumer sa
caméra ne rend pas l'heure précédente plus rentable. Les constantes sont dans
`src/events/voiceLeveling.js`.

La présence ne compte pas dans trois cas :

- **Salon AFK** (`afkChannelId`) : la session est soldée puis abandonnée
- **Membre seul** dans le salon : il faut au moins `2` membres humains, vérifié à chaque versement
- **Sourdine** (personnelle ou imposée par un modérateur) : le temps passe mais n'est pas rattrapable

## Minecraft
- `/link <pseudo> [@membre]` — relie un compte Minecraft à un compte Discord (option `membre` réservée au staff)
- `/unlink [@membre]` — retire la liaison (le staff peut retirer celle d'un autre membre)
- `/whois [pseudo] [@membre]` — affiche le membre Discord, le statut de la liaison et la progression
- `/link-review` *(staff)* — liste les demandes de liaison en attente
- `/link-approve @membre` *(staff)* — valide une demande ; le membre est prévenu par MP
- `/link-reject @membre [raison]` *(staff)* — refuse et supprime une demande

### Serveur cracké ou premium
Le mode se règle dans `src/config.js` avec `minecraftMode` :

| Mode | Comportement |
|------|--------------|
| `'cracked'` *(défaut)* | Aucun appel à Mojang : le bot ne peut pas prouver qu'un joueur possède son pseudo. L'UUID est calculé hors-ligne (MD5 de `OfflinePlayer:<pseudo>`), exactement comme le serveur. |
| `'premium'` | Le pseudo est vérifié auprès de l'API Mojang ; un pseudo inexistant est refusé et seul le vrai propriétaire peut se lier. |

En mode cracké, **rien n'empêche deux membres de réclamer le même pseudo**. Avec
`requireLinkApproval: true` (par défaut), la seconde demande passe au statut
*en attente de validation* et le staff est prévenu dans `linkReviewChannelId`
(ou consulte la file avec `/link-review`). `/link-approve` et `/link-reject`
tranchent le conflit. Les liaisons créées par un membre du staff sont validées d'office.

**Un seul détenteur par pseudo** : approuver une demande sur un pseudo déjà
validé pour quelqu'un d'autre rétrograde l'ancien détenteur (sa liaison est
conservée, seule la mention « vérifié » lui est retirée). Rien n'est supprimé.

Les pseudos sont comparés **sans tenir compte de la casse** (`Notch` et `notch`
désignent le même joueur), comme sur un serveur Minecraft. En revanche l'UUID
hors-ligne dépend de la casse, exactement comme côté serveur.

Trois statuts existent (`status`) : `verified` (validé par le staff),
`pending` (en attente) et `linked` (liaison simple, non vérifiable, mode cracké).
La colonne `verified` est distincte et ne vaut `1` que si **Mojang** a confirmé
l'identité : c'est elle, et elle seule, qui autorise l'affichage du skin. Un UUID
hors-ligne ne correspond à aucune texture réelle.

`/link-review` affiche 10 demandes par page (`page:<n>` pour les suivantes).

## Utilitaires
- `/help` — commandes classées par catégorie dans un menu déroulant (Sommaire, Général, Communauté, Progression, Minecraft, Tickets, Modération, Configuration)
- `/ping`, `/info`, `/userinfo [@membre]`, `/serverinfo`
- `/astronomy`, `/nebula-fact` — faits aléatoires sur l'espace
- `/avatar [@membre]`, `/banner [@membre]` — affiche l'avatar ou la bannière

## Logs
Toutes les actions de modération sont enregistrées :
1. Dans le fichier `logs/moderation.log` (dossier réglable avec `logDir`)
2. Dans un salon Discord configurable via `/setup` → **Salon de logs**

En cas de plantage ou d'arrêt (Ctrl+C, `SIGTERM`), le bot ferme proprement le client Discord
et la base SQLite. Une erreur non gérée est journalisée avec la trace complète.

Le serveur HTTP du bot expose ces journaux en lecture : `GET /api/logs?limit=<n>` renvoie
les dernières entrées déjà analysées (horodatage, niveau, message), et `GET /logs-data.js`
sert le même contenu sous la forme attendue par la page « Journaux » du site. Les deux
passent par `buildLogPayload`, qui tronque les identifiants Discord à quatre chiffres de
chaque côté (`1575213853204152524` devient `1575…2524`) : le journal reste public sans
rendre un compte reconnaissable, et la même personne se suit d'une ligne à l'autre.

## Installation

1. Crée une application sur le [Discord Developer Portal](https://discord.com/developers/applications), ajoute un bot et copie son token.
2. Active les intents nécessaires dans l'onglet **Bot** :
   - **Presence Intent**
   - **Server Members Intent**
   - **Message Content Intent**

   L'intent **Voice States** n'est pas privilégié : il est déclaré dans le code
   (`GatewayIntentBits.GuildVoiceStates`, dans `src/index.js`) et ne demande
   aucune activation dans le portail.
3. Crée **`src/config.local.js`** avec tes vraies valeurs (pas de fichier `.env`).
   Il est gitignoré et fusionné par-dessus les valeurs par défaut de
   `src/config.js`, qui reste un modèle public sans secret :

   ```js
   module.exports = {
     token: 'ton-token',
     clientId: 'ton-client-id',
     guildId: 'ton-guild-id'
   };
   ```

   Toutes les clés sont commentées dans `src/config.js`, qui fait foi. Seules
   `token`, `clientId` et `guildId` sont nécessaires au premier démarrage ; le
   reste a une valeur par défaut raisonnable et se règle souvent depuis Discord
   (`/setup`) ou depuis le site.

   | Clé | Défaut | Rôle |
   | --- | --- | --- |
   | `token` | vide | Token du bot. Sans lui, seul le site tourne (lecture seule) |
   | `clientId` | vide | ID de l'application, pour enregistrer les commandes slash |
   | `guildId` | vide | ID du serveur où les commandes sont enregistrées |
   | `modLogsChannelId` | vide | Salon de logs par défaut, sinon réglé par `/setup` |
   | `embedColor` | `0x2b3038` | Ardoise, couleur par défaut des embeds |
   | `accentColor` | `0x1f3a5f` | Bleu foncé : action, sélection |
   | `errorColor` | `0xa8403f` | Rouge éteint : refus, échec |
   | `successColor` | `0x3f7d5c` | Vert éteint : réussite |
   | `warningColor` | `0xa8823c` | Ambre éteint : avertissement |
   | `logDir` | `logs` | Journaux (`bot.log`, `moderation.log`), relatifs à la racine |
   | `dbPath` | `data/nebula.sqlite` | Base SQLite |
   | `backupDir` | `data/backups` | Copies écrites par `npm run backup` et toutes les 6 h en service |
   | `levelingCooldownMs` | `60000` | Anti-spam XP : un gain par minute et par membre |
   | `dashboardEnabled` | `true` | Sert le dossier `site/` en HTTP |
   | `dashboardPort` | `25718` | Port d'écoute (`SERVER_PORT`, puis `PORT`, sinon celui-ci) |
   | `dashboardHost` | `0.0.0.0` | Interface d'écoute |
   | `dashboardToken` | vide | Jeton d'écriture pour l'API et secret de signature ; vide = site en lecture seule |
   | `dashboardUrl` | vide | Adresse publique donnée par `/site-link` et cible du 308 depuis HTTP en clair |
   | `sessionSecret` | vide | Secret des cookies de session ; vide = `dashboardToken`. Changer déconnecte tout le monde |
   | `dashboardSecureCookies` | `false` | Force `Secure` sur le cookie même derrière un proxy qui ne transmet pas `X-Forwarded-Proto` |
   | `trustProxy` | `false` | Lit `CF-Connecting-IP` / `X-Forwarded-For` pour les budgets par IP. À `true` derrière Cloudflare, à `false` en écoute directe |
   | `linkCodeTtlMinutes` | `10` | Durée de vie d'un code `/site-link` |
   | `minecraftMode` | `'cracked'` | Serveur sans auth Mojang (`cracked`), ou pseudo vérifié auprès de Mojang (`premium`) |
   | `requireLinkApproval` | `true` | En mode cracké, un pseudo déjà réclamé attend la validation du staff |
   | `linkReviewChannelId` | vide | Salon des demandes de liaison ; sans ID, on les traite par `/link-review` |
   | `levelRoles` | `[]` | Rôles de récompense par palier, `{ level, roleId }` |
   | `staffRoleIds` | `[]` | IDs de **rôles** comptés comme staff en plus des permissions Discord |
   | `webOwnerIds` | `[]` | IDs de **comptes** qui administrent le site et distribuent les accès |
   | `maxPurgeCount` | `100` | Plafond de messages pour `/purge` |
   | `transcriptRetentionDays` | `30` | Conservation des transcriptions de tickets, purgées au démarrage |
4. Installe les dépendances : `npm install`
5. Lance le bot : `npm start`

### Déploiement

Le bot peut tourner en simple `node src/index.js`, mais pour la production il est recommandé de le gérer avec un gestionnaire de processus — **PM2** ou **systemd** sont les choix courants :

```bash
# PM2
pm2 start src/index.js --name nebula --max-memory-restart 1G

# systemd (fichier /etc/systemd/system/nebula.service)
[Service]
WorkingDirectory=/opt/nebula
ExecStart=/usr/bin/node src/index.js
Restart=always
Environment=NODE_ENV=production
```

**Derrière un proxy (Cloudflare, reverse-proxy HTTP(S)).** Pour que les budgets anonymes (`/api/register`, `/api/login`) comptent l'adresse du visiteur et non celle du proxy, passe `trustProxy: true` dans `src/config.local.js` et configure ton proxy pour transmettre `CF-Connecting-IP` ou `X-Forwarded-For`. Sans cela, tous les visiteurs partagent une seule adresse IP et huit inscriptions suffisent à bloquer le site.

**HTTPS.** Le port du site (`dashboardPort`, par défaut `25718`) reste en HTTP clair sur le serveur ; un reverse-proxy ou Cloudflare doit servir le HTTPS et transférer vers ce port. Quand le site n'est joignable qu'en HTTPS, l'en-tête `Strict-Transport-Security` est ajouté aux réponses, les cookies de session passent en `Secure`, et toute requête entrant en HTTP sur le port brut obtient un **308** permanent vers `config.dashboardUrl`. Renseigne cette URL dans `src/config.local.js` pour activer ce mécanisme.

**Hébergement Enzonic.** Les scripts `.scout/deploy-index.js` gèrent le déploiement automatique : tarball GitHub, base SQLite sauvegardée dans `data/backups/`, réécriture de `/index.js`, signature SHA écrite dans `.deploy-sha`. Un redémarrage se fait par la console du panel ou `power_action restart`.

### Tests

```bash
npm run lint          # contrôle syntaxique de tous les fichiers .js
npm test
npm run test:coverage # même suite avec un plancher de couverture (CI)
```

La suite couvre le chargement des commandes, les permissions par défaut, la liaison
Minecraft, les auto-rôles, les niveaux, les votes de suggestions, l'XP vocal, les
handlers d'arrêt et le serveur HTTP du site (en-têtes de sécurité, caviardage et
purge des journaux). `npm run test:site` charge en plus les dictionnaires et
exécute le script de chaque page. Chaque fichier de test utilise une base SQLite
temporaire : `data/nebula.sqlite` n'est jamais touchée.

> **Node.js 22.5 ou plus est requis** : la base SQLite utilise le module natif `node:sqlite`.

Les commandes slash s'enregistrent automatiquement sur ton serveur au démarrage.

## Permissions nécessaires au bot

- Modérer les membres
- Bannir des membres
- Expulser des membres
- Gérer les messages
- Gérer les rôles
- Gérer les salons (pour les tickets et slowmode)
- Lire les historiques, envoyer des messages, intégrer des liens, utiliser les commandes slash

Les commandes de modération déclarent leur permission Discord par défaut : elles
n'apparaissent donc que pour les membres qui la possèdent (sauf si un admin les
autorise explicitement). Pour les membres du staff qui n'ont pas la permission
Discord correspondante, ajoute leur rôle à `staffRoleIds` dans `src/config.js`.

## Structure du projet

```
src/
  index.js              # Point d'entrée + chargement commandes/événements
  config.js             # Modèle de configuration (valeurs vides, versionné)
  config.local.js       # Vraies valeurs (token, IDs), gitignoré
  events/
    ready.js            # Connexion + enregistrement commandes slash
    interactionCreate.js# Commandes slash + menus déroulants + boutons
    welcome.js          # Message de bienvenue aux nouveaux membres
    leveling.js         # Système XP (messageCreate)
    voiceLeveling.js    # XP vocal (voiceStateUpdate) : durée, stream, caméra
  commands/
    moderation/         # warn, timeout, untimeout, ban, unban, kick, purge, slowmode, addrole, removerole, warns, clearwarns, case, xp-give, xp-set, xp-reset, link-approve, link-reject, link-review
    general/            # help, ping, info, setup, userinfo, serverinfo, astronomy, nebula-fact, suggest, stats-mod, avatar, banner, rank, leaderboard, link, unlink, whois, ticket-close, site-link
  utils/
    database.js         # Base SQLite (node:sqlite) : warns, tickets, suggestions, auto-roles, XP, liens MC, paramètres
    logger.js           # Journaux console + fichiers (bot.log, moderation.log)
    embeds.js           # Embeds de base + logs de modération
    modlog.js           # Envoi des actions dans le salon Discord de logs
    ticket.js           # Logique des tickets (panel + création salons)
    transcript.js       # Transcriptions HTML des tickets + purge
    roles.js            # Panel de rôles auto-attribuables + auto-rôles à l'arrivée
    permissions.js      # Détection du staff (permissions + staffRoleIds)
    levels.js           # Courbe d'XP, plafond de niveau, formatage des milliers
    suggestions.js      # Boutons de vote Pour / Contre des suggestions
    process.js          # Arrêt propre et handlers d'erreurs non gérées
    minecraft.js        # Pseudo, UUID hors-ligne, profil Mojang
    help.js             # Menu déroulant de /help (catégories de commandes)
    logparse.js         # Analyse des journaux (partagée par le site et le serveur)
    levelSettings.js    # Réglages XP persistés en base (fenêtre, paliers de rôles)
    modules.js          # Registre des réglages par serveur (champs, groupes, validation)
    consents.js         # Documents légaux et acceptation par compte et par serveur
  web/
    server.js           # Serveur HTTP du site + API (logs, niveaux, modules, compte)
    auth.js             # Comptes du site : scrypt, sessions, cookie nebula_session
    access.js           # Niveaux d'accès au tableau de bord (none / read / write)
tests/
  helpers/              # Amorçage (config de test, base temporaire) + faux objets Discord
  *.test.js             # Commandes, liaison MC, auto-rôles, niveaux, permissions, process,
                        # serveur web (dashboard, modules, comptes), pages du site
data/
  nebula.sqlite         # Base de données (créée automatiquement)
  transcripts/          # Transcriptions de tickets (purgées après transcriptRetentionDays)
logs/
  bot.log               # Journaux généraux
  moderation.log        # Journaux de modération
site/
  index.html            # Vue d'ensemble du dossier de vérification
  terms.html            # Conditions d'utilisation
  privacy.html          # Politique de confidentialité (RGPD)
  logs.html             # Journaux d'exécution, filtrables
  levels.html           # Simulateur de courbe d'XP et de paliers
  modules.html          # Réglages par serveur (progression, vocal, suggestions, accueil)
  account.html          # Compte du site et consentements serveur par serveur
  i18n.js               # Application de la langue (EN par défaut, FR disponible)
  lang/en.js            # Dictionnaire anglais (langue par défaut)
  lang/fr.js            # Dictionnaire français
  build-logs.js         # Génère logs-data.js depuis logs/bot.log
  style.css, fonts.css  # Feuille unique + polices IBM Plex locales
  favicon.svg           # Icône unique (lanterne), référencée par les 7 pages
```

## Site public

Le dossier `site/` contient le site de vérification Discord : conditions
d'utilisation, politique de confidentialité, journaux et simulateur de niveaux.
Aucune dépendance npm.

**Le bot sert lui-même ce site.** Au démarrage, `src/web/server.js` écoute sur
`dashboardPort` (`25718` par défaut, surchargeable par `SERVER_PORT` ou `PORT`)
et sert les pages de `site/` ainsi que les routes d'API ci-dessous. Le client
Discord est passé au serveur (`startDashboard(client)`) : il lui sert à vérifier
qu'un compte connecté est bien membre du serveur visé et qu'il en fait partie du
staff.

| Route | Méthode | Rôle |
| --- | --- | --- |
| `/healthz` | GET | État du service : `{"ok":true,"bot":true,"ready":true,"database":true,"uptime":42,"sha":"33f42ad"}` |
| `/api/logs?limit=<n>` | GET | Dernières entrées du journal (1 à 500, 200 par défaut), identifiants tronqués |
| `/api/logs/clear` | POST | Vide `logs/bot.log` (propriétaire du site ou jeton seulement) |
| `/logs-data.js` | GET | Le même contenu sous forme de script `window.NEBULA_LOGS` |
| `/api/levels` | GET | Fenêtre XP et paliers actuels, `canWrite` selon la session |
| `/api/levels` | POST | Enregistre la fenêtre et les paliers en base |
| `/api/modules` | GET | Tous les réglages par serveur, groupés par module |
| `/api/modules` | POST | Enregistre un lot de réglages (`{clé: valeur}`) |
| `/api/session` | GET | Compte connecté, serveurs communs, consentements, niveau d'accès |
| `/api/register` | POST | Création de compte (`username`, `password`, `code`) |
| `/api/login` / `/api/logout` | POST | Ouverture ou fermeture de session |
| `/api/consent` | POST | Enregistre l'acceptation d'un document pour un serveur |
| `/api/access` | GET | Accès nominatifs d'un serveur (propriétaire seulement) |
| `/api/access` | POST | Accorde (`read` / `write`) ou retire (`level: null`) un accès |

Seules les pages connues sont servies (`PAGES` dans `server.js`) : tout autre
chemin répond 404, et les remontées `..` sont refusées. Toutes les réponses
portent `X-Content-Type-Options: nosniff` et `Referrer-Policy: no-referrer` ;
le site sert son icône depuis `site/favicon.svg`, référencée par les sept pages.

**Purge des journaux.** La page « Journaux » propose un bouton qui vide
`logs/bot.log` (`POST /api/logs/clear`), affiché seulement si `GET /api/logs`
l'annonce dans `canClear` : l'action est globale et définitive. Y ont droit le
propriétaire du site (`webOwnerIds`) et le `dashboardToken` ; un accès `write`
nominatif ne suffit pas. La purge réécrit une ligne qui nomme l'auteur, pour que
le fichier vidé garde la trace de qui l'a vidé.

**Écriture.** Les réglages (niveaux, modules) s'enregistrent par la **session du
compte connecté** : le serveur vérifie que ce compte est lié à un membre du staff
du serveur visé (permission *Gérer les salons*, administrateur, ou rôle listé dans
`staffRoleIds`). Aucun jeton à coller dans la page. `dashboardToken` reste accepté
en parallèle (`Bearer` ou `X-Dashboard-Token`) pour un usage en ligne de commande,
et sert aussi de secret de signature pour les sessions et les cookies.

**Accès par identifiant Discord.** Un accès peut aussi être donné nommément à un
compte Discord, sans rôle ni permission sur le serveur, avec deux niveaux :
`read` (consultation des réglages) et `write` (consultation et enregistrement).
L'accès est stocké en base par serveur (table `web_access`) et se gère depuis la
page « Compte », section *Accès au tableau de bord*. Seuls les comptes listés dans
`webOwnerIds` (identifiants de **compte**, à ne pas confondre avec les identifiants
de rôle de `staffRoleIds`) voient cette section ; ils ont l'écriture partout et
peuvent accorder ou retirer l'accès des autres. Le jeton `dashboardToken` n'est
pas accepté sur `/api/access`, pour qu'un jeton égaré ne permette pas de se créer
un accès permanent.

Récapitulatif des droits d'écriture : jeton de tableau de bord, propriétaire du
site (`webOwnerIds`), staff du serveur Discord, ou accès `write` accordé en base.
`GET /api/session`, `/api/levels` et `/api/modules` renvoient le niveau effectif
dans `access` (et `canWrite`), pour que la page grise ce qui est en lecture seule.

**Compte et consentements.** Avec `dashboardToken` renseigné, `POST /api/register`
crée un compte à partir d'un code à usage unique obtenu par `/site-link` sur
Discord. La session tient dans un seul cookie `nebula_session` (`HttpOnly`,
`SameSite=Lax`), dont seule l'empreinte est stockée en base. Les acceptations des
conditions et de la politique sont enregistrées **par compte et par serveur** :
accepter sur un serveur ne vaut pas pour un autre, et chaque relevé conserve la
version du document (voir `src/utils/consents.js`).

**Tentatives de connexion.** `POST /api/login` compte les échecs par pseudo
(5 par quart d'heure) et par adresse IP (20, pour ne pas bloquer tout un foyer
derrière un NAT). Le budget épuisé renvoie `429` avec `error:
"too_many_attempts"` et un en-tête `Retry-After` ; une connexion réussie remet
les compteurs du pseudo et de l'IP à zéro. Compteurs en mémoire, remis à zéro
au redémarrage (`resetLoginAttempts()` pour les tests).

**Derrière un proxy.** Ces budgets, comme celui de `POST /api/register`
(8 comptes par quart d'heure et par IP), comptent l'adresse de la connexion
TCP. Quand le site n'est joignable qu'à travers Cloudflare ou le proxy de
l'hébergeur, c'est l'adresse du proxy : tous les visiteurs partagent alors un
seul budget, et huit inscriptions suffisent à bloquer le site pour tout le
monde. Passer `trustProxy: true` dans `src/config.local.js` fait lire
`CF-Connecting-IP` (posé par Cloudflare), à défaut le dernier saut de
`X-Forwarded-For`. La laisser à `false` en écoute directe : n'importe qui
pourrait alors inventer ces en-têtes et s'offrir un budget neuf à chaque essai.

Changer la fenêtre, les paliers ou un module s'applique sans redémarrage : la
commande écrit en base et met à jour la configuration en mémoire.

Le serveur n'empêche jamais le bot de démarrer : un port déjà pris est journalisé
et Discord continue de tourner seul. L'inverse est vrai aussi : sans `token`, le
site et l'API restent en ligne (lecture seule) et seul Discord est indisponible,
le temps de renseigner la valeur dans `src/config.js`.

```bash
npm run site:logs     # régénère site/logs-data.js depuis logs/bot.log
npm run test:site     # pages : dictionnaires, courbe XP, filtres et purge des journaux
```

Ouvrir `site/index.html` depuis le disque reste possible : la page « Journaux »
affiche alors l'export figé produit par `npm run site:logs`. Servi par le bot, le
même HTML lit les journaux en direct (rafraîchis toutes les 20 s) et enregistre
les réglages.

**Bilingue.** Chaque page charge `lang/en.js` puis `lang/fr.js` avant `i18n.js`,
qui applique la langue au chargement. L'anglais est la langue par défaut ; la
bascule EN / FR en haut de page est mémorisée dans `localStorage`. Les chaînes
vivent dans les deux dictionnaires, jamais dans le HTML : un texte sans
dictionnaire s'affiche dans la langue écrite en dur dans la page.

## Style du site

Le site reste un dossier technique : ni émoji ni illustration dans les pages, la
couleur y remplace le décor.

- Quatre accents (`--accent-sky`, `--accent-mint`, `--accent-amber`,
  `--accent-lilac` dans `site/style.css`) identifient les groupes de modules, un
  par groupe, grâce à `data-group` posé sur la carte : filet de 3 px, fond teinté
  sur la gauche, titre et pastille de la teinte. La couleur ne porte jamais seule
  une information, le titre du bloc reste lisible sans elle.
- La lanterne (`--lantern`) marque la structure de toutes les pages : icônes et
  libellés de la navigation, filet devant les titres de section, pastille des
  surtitres, chiffres du dossier (`stat__value--accent`) et bouton principal.
- `--ok` et `--err` ne s'appliquent qu'à des valeurs mesurées (le compte
  d'erreurs des journaux), jamais à un décor.
- Contraste vérifié à 4,5:1 au minimum sur chaque surface ; les accents du site
  tournent entre 6,5:1 et 10:1.

## Style des embeds

Les embeds suivent une seule direction graphique, décrite dans `src/utils/embeds.js`.

- Palette réduite à quatre couleurs sémantiques (`src/config.js`) : ardoise par défaut,
  bleu foncé pour une action ou une sélection, rouge éteint pour un refus, vert éteint
  pour une réussite, ambre éteint pour un avertissement.
- Les icônes ✅ ❌ ⚠️ n'apparaissent que dans le titre, jamais dans les champs.
- Les chiffres sont écrits en code inline (`` `12` ``), la signature de la ligne
  d'action est un simple `›`.
- Le pied de page est toujours préfixé par `Nebula •` et nomme la section
  (`Tickets`, `Niveaux`, `Modération`…).
