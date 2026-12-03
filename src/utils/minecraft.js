const crypto = require('crypto');
const config = require('../config');

const MOJANG_PROFILE = 'https://api.mojang.com/users/profiles/minecraft';
const USERNAME_RE = /^[A-Za-z0-9_]{3,16}$/;

/**
 * Mode effectif : seul 'premium' active l'authentification Mojang.
 * Toute valeur inconnue retombe sur 'cracked', le défaut du projet.
 */
function resolvedMode() {
  const mode = String(config.minecraftMode ?? '').trim().toLowerCase();
  return mode === 'premium' ? 'premium' : 'cracked';
}

/**
 * Vrai si le serveur fonctionne en mode cracké (pas d'auth Mojang).
 */
function isCracked() {
  return resolvedMode() === 'cracked';
}

/**
 * Calcule l'UUID hors-ligne d'un pseudo, identique à celui généré par un
 * serveur Minecraft en mode cracké : MD5 de "OfflinePlayer:<pseudo>",
 * version 3, variante RFC 4122.
 */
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

/**
 * Interroge l'API Mojang pour récupérer le profil d'un pseudo Minecraft.
 * Utilisé uniquement en mode premium.
 * Retourne { name, uuid, uuidFormatted } ou null si le pseudo n'existe pas.
 * Lève une erreur réseau si l'API est injoignable.
 */
async function fetchMinecraftProfile(username) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(`${MOJANG_PROFILE}/${encodeURIComponent(username)}`, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Nebula-Discord-Bot/1.0' }
    });

    // Mojang répond 204 (ou 404 selon les cas) quand le pseudo n'existe pas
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

/**
 * Résout le profil Minecraft d'un pseudo selon le mode du serveur.
 *
 * - cracké  : aucune vérification réseau, UUID hors-ligne (non vérifiable).
 * - premium : vérification Mojang obligatoire, null si le pseudo n'existe pas.
 *
 * Retourne { name, uuid, uuidFormatted, verified }.
 * `verified` indique si l'identité a été confirmée par Mojang.
 */
async function resolveProfile(username) {
  if (isCracked()) {
    const uuid = offlineUuid(username);
    return { name: username, uuid, uuidFormatted: uuid, verified: false };
  }

  const profile = await fetchMinecraftProfile(username);
  if (!profile) return null;
  return { ...profile, verified: true };
}

/**
 * Ajoute les tirets au UUID non formaté renvoyé par Mojang.
 */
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

/**
 * Récupère l'image d'un skin.
 * En mode cracké, l'UUID hors-ligne ne correspond à aucun skin réel :
 * on renvoie null pour éviter une image cassée.
 */
function skinUrl(rawUuid, verified = true) {
  if (!rawUuid || !verified) return null;
  return `https://crafatar.com/avatars/${rawUuid}?size=256&overlay`;
}

/**
 * Valide le format d'un pseudo Minecraft.
 */
function isValidUsername(name) {
  return USERNAME_RE.test(name);
}

/**
 * Normalise un pseudo pour les comparaisons (les serveurs crackés sont
 * insensibles à la casse).
 */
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
