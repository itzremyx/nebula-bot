const { addXP, getGuildFeature } = require('../utils/database');
const { getModuleValue } = require('../utils/modules');
const { announceLevelUp } = require('./leveling');

const VOICE_XP_PER_MINUTE = 2;

const STREAM_BONUS = 1;
const CAMERA_BONUS = 1;

const MIN_SESSION_MS = 60 * 1000;

const TICK_MS = 60 * 1000;

const MIN_CHANNEL_MEMBERS = 2;

const sessions = new Map();

function humanMemberCount(guild, channelId) {
  const states = guild?.voiceStates?.cache;
  if (!channelId || !states || typeof states.filter !== 'function') return null;
  return states.filter(state => state.channelId === channelId && !state.member?.user?.bot).size;
}

function minChannelMembers(guildId) {
  if (!guildId) return MIN_CHANNEL_MEMBERS;
  const configured = getModuleValue(guildId, 'voice_min_members');
  return Number.isInteger(configured) && configured >= 1 ? configured : MIN_CHANNEL_MEMBERS;
}

function isSuppressed(session) {
  if (session.deaf) return true;
  const guild = session.client?.guilds?.cache?.get(session.guildId) ?? null;
  const count = humanMemberCount(guild, session.channelId);
  return count !== null && count < minChannelMembers(session.guildId);
}

function voiceMultiplier({ streaming, camera }) {
  if (camera) return 1 + STREAM_BONUS + CAMERA_BONUS;
  if (streaming) return 1 + STREAM_BONUS;
  return 1;
}

function voiceXpFor(durationMs, flags) {
  const minutes = Math.floor(durationMs / TICK_MS);
  if (minutes <= 0) return 0;
  return Math.round(minutes * VOICE_XP_PER_MINUTE * voiceMultiplier(flags));
}

function flushSession(session, now = Date.now()) {
  const elapsed = now - session.lastAwarded;
  if (elapsed < TICK_MS) return null;

  const ticks = Math.floor(elapsed / TICK_MS);
  session.lastAwarded += ticks * TICK_MS;

  if (isSuppressed(session)) return null;

  const xp = voiceXpFor(ticks * TICK_MS, session);
  if (xp <= 0) return null;

  return { result: addXP(session.userId, session.guildId, xp), guildId: session.guildId, userId: session.userId };
}

function announce(client, flushed) {
  if (!flushed || !flushed.result.leveledUp) return;
  const guild = client?.guilds?.cache?.get(flushed.guildId) ?? null;
  const member = guild?.members?.cache?.get(flushed.userId) ?? null;
  announceLevelUp({
    guild,
    member,
    userId: flushed.userId,
    result: flushed.result
  }).catch(() => {   });
}

function endSession(client, key) {
  const session = sessions.get(key);
  if (!session) return null;
  sessions.delete(key);

  if (Date.now() - session.since < MIN_SESSION_MS) return null;

  const flushed = flushSession(session);
  announce(client, flushed);
  return flushed ? flushed.result : null;
}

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

    if (getGuildFeature(guild.id, 'xp_enabled') !== 'true') {
      sessions.delete(key);
      return;
    }

    if (!channelId) {
      endSession(guild.client, key);
      return;
    }

    if (guild.afkChannelId && channelId === guild.afkChannelId) {
      endSession(guild.client, key);
      return;
    }

    const streaming = Boolean(newState.streaming);
    const camera = Boolean(newState.selfVideo);
    const deaf = Boolean(newState.selfDeaf || newState.deaf);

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
