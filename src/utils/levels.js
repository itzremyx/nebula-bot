// Progression XP : formules partagées par la base de données, /rank et /leaderboard.
// Un seul endroit à modifier si la courbe change.

// Niveau maximum atteignable (évite une progression infinie et un embed
// de montée de niveau à chaque message sur les très gros comptes).
const MAX_LEVEL = 100;

// Coefficient de la courbe : plus il est bas, plus les niveaux montent vite.
// 25 (au lieu de 50) rend les premiers paliers accessibles : le niveau 10
// demande 2 025 XP au total.
const XP_COEFFICIENT = 25;

/**
 * XP total nécessaire pour atteindre un niveau donné.
 * Courbe : 25 * (level - 1)^2
 */
function xpForLevel(level) {
  return XP_COEFFICIENT * (level - 1) ** 2;
}

/**
 * Niveau correspondant à un total d'XP, plafonné à MAX_LEVEL.
 */
function levelFromXp(xp) {
  const level = Math.floor(Math.sqrt(Math.max(0, xp) / XP_COEFFICIENT)) + 1;
  return Math.min(MAX_LEVEL, level);
}

/**
 * Progression (0-100) vers le niveau suivant.
 */
function progressFor(xp, level) {
  if (level >= MAX_LEVEL) return 100;

  const currentLevelXP = xpForLevel(level);
  const nextLevelXP = xpForLevel(level + 1);
  const span = nextLevelXP - currentLevelXP;
  if (span <= 0) return 100;

  return Math.min(100, Math.max(0, Math.floor(((xp - currentLevelXP) / span) * 100)));
}

/**
 * Formate un nombre d'XP avec un séparateur de milliers : 1 250, 12 500.
 * Les espaces insécables produits par `fr-FR` sont ramenés à une espace
 * simple : le rendu Discord et les tests restent prévisibles.
 */
function formatXP(amount) {
  const value = Math.max(0, Math.floor(Number(amount) || 0));
  return value.toLocaleString('fr-FR').replace(/[\u00a0\u202f]/g, ' ');
}

module.exports = { MAX_LEVEL, XP_COEFFICIENT, xpForLevel, levelFromXp, progressFor, formatXP };
