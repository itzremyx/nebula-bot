// Progression XP : formules partagées par la base de données, /rank et /leaderboard.
// Un seul endroit à modifier si la courbe change.

// Niveau maximum atteignable (évite une progression infinie et un embed
// de montée de niveau à chaque message sur les très gros comptes).
const MAX_LEVEL = 100;

/**
 * XP total nécessaire pour atteindre un niveau donné.
 * Courbe : 50 * (level - 1)^2
 */
function xpForLevel(level) {
  return 50 * (level - 1) ** 2;
}

/**
 * Niveau correspondant à un total d'XP, plafonné à MAX_LEVEL.
 */
function levelFromXp(xp) {
  const level = Math.floor(Math.sqrt(Math.max(0, xp) / 50)) + 1;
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

module.exports = { MAX_LEVEL, xpForLevel, levelFromXp, progressFor };
