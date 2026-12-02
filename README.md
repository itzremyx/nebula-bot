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
- `/setup` → **Auto-rôles** : gère les rôles que les membres peuvent s'attribuer eux-mêmes

## ✨ Système XP / Niveaux
- `/setup` → **Système XP** : active/désactive le système de niveaux
- `/rank [@membre]` — affiche le niveau et la progression XP d'un membre
- Les membres gagnent de l'XP en discutant (anti-spam : 1 fois par minute)
- Montée de niveau annoncée automatiquement dans le salon

## ℹ️ Utilitaires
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
3. Copie `.env.example` vers `.env` et remplis les valeurs :
   - `DISCORD_TOKEN` : token du bot
   - `CLIENT_ID` : ID de l'application (client ID)
   - `GUILD_ID` : ID de ton serveur Minecraft
   - `MOD_LOGS_CHANNEL_ID` : ID du salon de logs par défaut (optionnel si utilisé via `/setup`)
4. Installe les dépendances : `npm install`
5. Lance le bot : `npm start`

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
  config.js             # Configuration (.env)
  events/
    ready.js            # Connexion + enregistrement commandes slash
    interactionCreate.js# Commandes slash + menus déroulants + boutons
    welcome.js          # Message de bienvenue aux nouveaux membres
    leveling.js         # Système XP (messageCreate)
  commands/
    moderation/         # warn, timeout, untimeout, ban, unban, kick, purge, slowmode, addrole, removerole, warns, clearwarns
    general/            # ping, info, setup, userinfo, serverinfo, astronomy, nebula-fact, suggest, stats-mod, avatar, banner, rank, ticket-close
  utils/
    database.js         # Base SQLite (warns, tickets, suggestions, auto-roles, XP, stats mod, paramètres)
    logger.js           # Journaux console + fichiers (bot.log, moderation.log)
    embeds.js           # Embeds thème galaxie + logs de modération
    modlog.js           # Envoi des actions dans le salon Discord de logs
    ticket.js           # Logique des tickets (panel + création salons)
data/
  nebula.sqlite         # Base de données (créée automatiquement)
logs/
  bot.log               # Journaux généraux
  moderation.log        # Journaux de modération
```

## Thème

- **Nom du bot** : Nebula
- **Biographie** : "Gardienne des galaxies et protectrice des serveurs communautaires Minecraft. Elle veille sur les membres sous les étoiles et applique les règles avec équité, là où les nébuleuses brillent."
