/**
 * XP vocal : attribue de l'XP tant qu'un membre reste connecté à un salon
 * vocal, avec des bonus pour le partage d'écran et la caméra.
 *
 * `voiceStateUpdate` ne fournit que des changements d'état : la durée réelle
 * est mesurée avec une horloge par salon, et chaque membre reçoit sa part au
 * moment où il quitte le salon, change de salon ou coupe son flux.
 */
const { addXP, getGuildFeature } = require('../utils/database');
const { getModuleValue } = require('../utils/modules');
const { announceLevelUp } = require('./leveling');

// XP de base par minute en vocal (niveau de base plus généreux que l'écrit :
// une minute de présence vaut environ trois messages).
const VOICE_XP_PER_MINUTE = 2;

// Bonus appliqués au gain de base, cumulables : écran puis caméra.
const STREAM_BONUS = 1;   // +100 %
const CAMERA_BONUS = 1;   // +100 % en plus du stream

// Un membre doit rester connecté ce temps minimum avant de gagner de l'XP :
// entre et sortir sans arrêt ne rapporte rien.
const MIN_SESSION_MS = 60 * 1000;

// Attribution par tranches d'une minute : un membre qui reste trois heures
// reçoit régulièrement de l'XP au lieu d'un unique gain à la sortie.
const TICK_MS = 60 * 1000;

// Nombre minimum de membres humains dans le salon pour que la présence compte,
// quand le réglage `voice_min_members` n'est pas encore en base. Seul dans un
// salon, on n'échange rien : le temps ne rapporte pas.
const MIN_CHANNEL_MEMBERS = 2;

// --- État en mémoire : un suivi par (serveur, membre) ------------------------
// Clé : `${guildId}-${userId}` -> { guildId, userId, channelId, since, lastAwarded, streaming, camera, deaf, client }
const sessions = new Map();

/**
 * Nombre de membres humains présents dans un salon vocal, d'après le cache du
 * serveur. Retourne `null` quand l'état vocal n'est pas disponible (cache
 * absent, cas des tests) : on ne pénalise alors pas le membre.
 */
function humanMemberCount(guild, channelId) {
  const states = guild?.voiceStates?.cache;
  if (!channelId || !states || typeof states.filter !== 'function') return null;
  return states.filter(state => state.channelId === channelId && !state.member?.user?.bot).size;
}

/**
 * Nombre minimum de membres pour que la présence compte, pour un serveur donné.
 * Le réglage `voice_min_members` (page Modules) prend le pas sur la constante.
 */
function minChannelMembers(guildId) {
  if (!guildId) return MIN_CHANNEL_MEMBERS;
  const configured = getModuleValue(guildId, 'voice_min_members');
  return Number.isInteger(configured) && configured >= 1 ? configured : MIN_CHANNEL_MEMBERS;
}

/**
 * Vrai quand la présence ne doit rien rapporter : sourdine, ou membre seul.
 * Vérifié à chaque versement, car le salon peut se vider sans qu'aucun
 * `voiceStateUpdate` ne soit émis pour ceux qui restent.
 */
function isSuppressed(session) {
  if (session.deaf) return true;
  const guild = session.client?.guilds?.cache?.get(session.guildId) ?? null;
  const count = humanMemberCount(guild, session.channelId);
  return count !== null && count < minChannelMembers(session.guildId);
}

/**
 * Multiplicateur appliqué au gain de base selon l'état du membre.
 * Sans partage ni caméra : ×1. Partage : ×2. Caméra : ×3.
 * Caméra allumée seule (sans stream) compte comme le partage.
 */
function voiceMultiplier({ streaming, camera }) {
  if (camera) return 1 + STREAM_BONUS + CAMERA_BONUS;
  if (streaming) return 1 + STREAM_BONUS;
  return 1;
}

/**
 * Gain d'XP pour une durée donnée. Toujours au moins 1 XP par tranche
 * complète, arrondi à l'entier le plus proche.
 */
function voiceXpFor(durationMs, flags) {
  const minutes = Math.floor(durationMs / TICK_MS);
  if (minutes <= 0) return 0;
  return Math.round(minutes * VOICE_XP_PER_MINUTE * voiceMultiplier(flags));
}

/**
 * Verse l'XP accumulé pour une session et met à jour l'horodatage.
 * Retourne le résultat de `addXP`, ou null si rien n'est dû.
 */
function flushSession(session, now = Date.now()) {
  const elapsed = now - session.lastAwarded;
  if (elapsed < TICK_MS) return null;

  // On ne récompense que les tranches complètes : le reste est reporté.
  const ticks = Math.floor(elapsed / TICK_MS);
  session.lastAwarded += ticks * TICK_MS;

  // Le temps s'écoule quand même : sortir de sourdine ne rend pas rattrapable
  // la période où la présence ne comptait pas.
  if (isSuppressed(session)) return null;

  const xp = voiceXpFor(ticks * TICK_MS, session);
  if (xp <= 0) return null;

  return { result: addXP(session.userId, session.guildId, xp), guildId: session.guildId, userId: session.userId };
}

/**
 * Annonce une montée de niveau obtenue en vocal. Le salon système sert de
 * destination : le membre n'a pas de salon textuel « courant ».
 */
function announce(client, flushed) {
  if (!flushed || !flushed.result.leveledUp) return;
  const guild = client?.guilds?.cache?.get(flushed.guildId) ?? null;
  const member = guild?.members?.cache?.get(flushed.userId) ?? null;
  announceLevelUp({
    guild,
    member,
    userId: flushed.userId,
    result: flushed.result
  }).catch(() => { /* déjà journalisé par announceLevelUp */ });
}

/**
 * Termine une session : verse ce qui est dû et oublie le suivi.
 */
function endSession(client, key) {
  const session = sessions.get(key);
  if (!session) return null;
  sessions.delete(key);

  // Trop court : la session n'a rien rapporté, et le suivi est abandonné.
  if (Date.now() - session.since < MIN_SESSION_MS) return null;

  const flushed = flushSession(session);
  announce(client, flushed);
  return flushed ? flushed.result : null;
}

// Battement : sans lui, un membre connecté sans changer d'état ne recevrait
// son XP qu'en quittant le salon. Démarré au premier événement vocal.
let ticker = null;
function ensureTicker(client) {
  if (ticker) return;
  ticker = setInterval(() => {
    for (const session of sessions.values()) {
      announce(client, flushSession(session));
    }
  }, TICK_MS);
  ticker.unref();
}

module.exports = {
  name: 'voiceStateUpdate',
  sessions,
  voiceMultiplier,
  voiceXpFor,
  flushSession,
  endSession,
  ensureTicker,
  isSuppressed,
  humanMemberCount,
  minChannelMembers,
  VOICE_XP_PER_MINUTE,
  MIN_SESSION_MS,
  MIN_CHANNEL_MEMBERS,
  TICK_MS,
  resetTicker() {
    if (ticker) clearInterval(ticker);
    ticker = null;
  },
  async execute(oldState, newState) {
    const member = newState.member ?? oldState.member;
    if (!member || member.user?.bot) return;

    const guild = newState.guild ?? oldState.guild;
    if (!guild) return;

    ensureTicker(guild.client);

    const key = `${guild.id}-${member.id}`;
    const channelId = newState.channelId;

    // Progression coupée en cours de session : on arrête le suivi sans rien verser.
    if (getGuildFeature(guild.id, 'xp_enabled') !== 'true') {
      sessions.delete(key);
      return;
    }

    // Déconnexion : plus de salon vocal.
    if (!channelId) {
      endSession(guild.client, key);
      return;
    }

    // Salon AFK : on solde le temps passé ailleurs, puis on ne suit plus rien.
    // Les membres y restent parfois des heures sans être devant leur écran.
    if (guild.afkChannelId && channelId === guild.afkChannelId) {
      endSession(guild.client, key);
      return;
    }

    const streaming = Boolean(newState.streaming);
    const camera = Boolean(newState.selfVideo);
    const deaf = Boolean(newState.selfDeaf || newState.deaf);

    // Arrivée, changement de salon, ou flux modifié : on verse d'abord ce que
    // la configuration précédente a produit (le bonus ne vaut pas rétroactivement).
    const session = sessions.get(key);
    if (session) {
      announce(guild.client, flushSession(session));
      session.channelId = channelId;
      session.streaming = streaming;
      session.camera = camera;
      session.deaf = deaf;
      session.client = guild.client;
      return;
    }

    sessions.set(key, {
      guildId: guild.id,
      userId: member.id,
      channelId,
      since: Date.now(),
      lastAwarded: Date.now(),
      streaming,
      camera,
      deaf,
      client: guild.client
    });
  }
};
