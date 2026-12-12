const crypto = require('crypto');
const config = require('../config');

const MOJANG_PROFILE = 'https://api.mojang.com/users/profiles/minecraft';
const USERNAME_RE = /^[A-Za-z0-9_]{3,16}$/;

function resolvedMode() {
  const mode = String(config.minecraftMode ?? '').trim().toLowerCase();
  return mode === 'premium' ? 'premium' : 'cracked';
}

function isCracked() {
  return resolvedMode() === 'cracked';
}

function offlineUuid(name) {
  const hash = crypto.createHash('md5').update(`OfflinePlayer:${name}`, 'utf8').digest();
  hash[6] = (hash[6] & 0x0f) | 0x30;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.toString('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20)
  ].join('-');
}

async function fetchMinecraftProfile(username) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(`${MOJANG_PROFILE}/${encodeURIComponent(username)}`, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Nebula-Discord-Bot/1.0' }
    });

    if (res.status === 204 || res.status === 404) return null;
    if (!res.ok) throw new Error(`Réponse inattendue de Mojang : HTTP ${res.status}`);

    const data = await res.json();
    if (!data?.id) return null;

    return {
      name: data.name,
      uuid: data.id,
      uuidFormatted: formatUuid(data.id)
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function resolveProfile(username) {
  if (isCracked()) {
    const uuid = offlineUuid(username);
    return { name: username, uuid, uuidFormatted: uuid, verified: false };
  }

  const profile = await fetchMinecraftProfile(username);
  if (!profile) return null;
  return { ...profile, verified: true };
}

function formatUuid(raw) {
  if (!raw || raw.length !== 32) return raw ?? null;
  return [
    raw.slice(0, 8),
    raw.slice(8, 12),
    raw.slice(12, 16),
    raw.slice(16, 20),
    raw.slice(20)
  ].join('-');
}

function skinUrl(rawUuid, verified = true) {
  if (!rawUuid || !verified) return null;
  return `https://crafatar.com/avatars/${rawUuid}?size=256&overlay`;
}

function isValidUsername(name) {
  return USERNAME_RE.test(name);
}

function normalizeName(name) {
  return String(name ?? '').trim();
}

module.exports = {
  isCracked,
  resolvedMode,
  offlineUuid,
  fetchMinecraftProfile,
  resolveProfile,
  formatUuid,
  skinUrl,
  isValidUsername,
  normalizeName,
  MOJANG_PROFILE
};
