const MOJANG_PROFILE = 'https://api.mojang.com/users/profiles/minecraft';

const USERNAME_RE = /^[A-Za-z0-9_]{3,16}$/;

/**
 * Interroge l'API Mojang pour récupérer le profil d'un pseudo Minecraft.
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
 * Récupère la peau (skin) d'un UUID pour l'afficher en avatar.
 */
function skinUrl(rawUuid) {
  if (!rawUuid) return null;
  return `https://crafatar.com/avatars/${rawUuid}?size=256&overlay`;
}

/**
 * Valide le format d'un pseudo Minecraft.
 */
function isValidUsername(name) {
  return USERNAME_RE.test(name);
}

module.exports = {
  fetchMinecraftProfile,
  formatUuid,
  skinUrl,
  isValidUsername,
  MOJANG_PROFILE
};
