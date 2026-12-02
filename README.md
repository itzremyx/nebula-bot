# Nebula — Bot de modération Galaxie

Bot Discord de modération sur le thème de la galaxie, conçu pour un **serveur communautaire Minecraft** (un seul serveur).

## 🛡️ Modération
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
- `/stats-mod [@membre]` — Statistiques de modération (30 jours)

## 🎫 Tickets
- `/setup` → **Panel de tickets** : crée un menu avec boutons (Stuff, Joueurs, Partenariat, Autre)
- Quand un joueur clique, un salon privé est créé pour lui + le staff
- `/ticket-close` — ferme le ticket actuel et supprime le salon après 5 secondes

## 🎉 Bienvenue
- `/setup` → **Salon de bienvenue** : choisit le salon où les nouveaux membres sont accueillis avec un embed galaxie

## 💬 Suggestions
- `/setup` → **Salon de suggestions** : définit le salon pour `/suggest`
- `/suggest <suggestion>` — poste une suggestion avec boutons Accepter / Refuser / En attente (staff uniquement)

## 🎭 Auto-rôles
- `/setup` → **Auto-rôles** : ajoute ou retire un rôle de la liste auto-attribuable
- `/setup` → **Panel de rôles** : publie le menu où les membres obtiennent eux-mêmes ces rôles (boutons, ou menu déroulant au-delà de 25 rôles)

## ✨ Système XP / Niveaux
- `/setup` → **Système XP** : active/désactive le système de niveaux
- `/rank [@membre]` — affiche le niveau et la progression XP d'un membre
- `/leaderboard [limite]` — classement XP du serveur
- Les membres gagnent de l'XP en discutant (anti-spam : 1 fois par minute)
- Montée de niveau annoncée automatiquement dans le salon
- Des rôles de récompense peuvent être attribués par palier (voir `src/config.js`)

## 🧭 Minecraft
- `/link <pseudo>` — relie ton compte Minecraft à ton compte Discord (vérifié auprès de Mojang)
- `/unlink` — retire la liaison
- `/whois [pseudo]` — affiche le membre Discord et la progression liés à un pseudo Minecraft

## ℹ️ Utilitaires
- `/help` — liste toutes les commandes du bot
- `/ping`, `/info`, `/userinfo [@membre]`, `/serverinfo`
- `/astronomy`, `/nebula-fact` — faits aléatoires sur l'espace
- `/avatar [@membre]`, `/banner [@membre]` — affiche l'avatar ou la bannière

## 📋 Logs
Toutes les actions de modération sont enregistrées :
1. Dans le fichier `logs/moderation.log`
2. Dans un salon Discord configurable via `/setup` → **Salon de logs**

## Installation

1. Crée une application sur le [Discord Developer Portal](https://discord.com/developers/applications), ajoute un bot et copie son token.
2. Active les intents nécessaires dans l'onglet **Bot** :
   - **Presence Intent**
   - **Server Members Intent**
   - **Message Content Intent**
3. Renseigne tes valeurs directement dans **`src/config.js`** (pas de fichier `.env`) :
   - `token` : token du bot
   - `clientId` : ID de l'application (client ID)
   - `guildId` : ID de ton serveur Minecraft
   - `modLogsChannelId` : ID du salon de logs par défaut (optionnel si utilisé via `/setup`)
4. Installe les dépendances : `npm install`
5. Lance le bot : `npm start`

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

## Structure du projet

```
src/
  index.js              # Point d'entrée + chargement commandes/événements
  config.js             # Configuration (token, clientId, guildId, thème)
  events/
    ready.js            # Connexion + enregistrement commandes slash
    interactionCreate.js# Commandes slash + menus déroulants + boutons
    welcome.js          # Message de bienvenue aux nouveaux membres
    leveling.js         # Système XP (messageCreate)
  commands/
    moderation/         # warn, timeout, untimeout, ban, unban, kick, purge, slowmode, addrole, removerole, warns, clearwarns
    general/            # help, ping, info, setup, userinfo, serverinfo, astronomy, nebula-fact, suggest, stats-mod, avatar, banner, rank, leaderboard, link, unlink, whois, ticket-close
  utils/
    database.js         # Base SQLite (node:sqlite) : warns, tickets, suggestions, auto-roles, XP, liens MC, paramètres
    logger.js           # Journaux console + fichiers (bot.log, moderation.log)
    embeds.js           # Embeds thème galaxie + logs de modération
    modlog.js           # Envoi des actions dans le salon Discord de logs
    ticket.js           # Logique des tickets (panel + création salons)
    roles.js            # Panel de rôles auto-attribuables
data/
  nebula.sqlite         # Base de données (créée automatiquement)
logs/
  bot.log               # Journaux généraux
  moderation.log        # Journaux de modération
```

## Thème

- **Nom du bot** : Nebula
- **Biographie** : "Gardienne des galaxies et protectrice des serveurs communautaires Minecraft. Elle veille sur les membres sous les étoiles et applique les règles avec équité, là où les nébuleuses brillent."
