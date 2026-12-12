const MAX_LEVEL = 100;

const XP_COEFFICIENT = 25;

function xpForLevel(level) {
  return XP_COEFFICIENT * (level - 1) ** 2;
}

function levelFromXp(xp) {
  const level = Math.floor(Math.sqrt(Math.max(0, xp) / XP_COEFFICIENT)) + 1;
  return Math.min(MAX_LEVEL, level);
}

function progressFor(xp, level) {
  if (level >= MAX_LEVEL) return 100;

  const currentLevelXP = xpForLevel(level);
  const nextLevelXP = xpForLevel(level + 1);
  const span = nextLevelXP - currentLevelXP;
  if (span <= 0) return 100;

  return Math.min(100, Math.max(0, Math.floor(((xp - currentLevelXP) / span) * 100)));
}

function formatXP(amount) {
  const value = Math.max(0, Math.floor(Number(amount) || 0));
  return value.toLocaleString('fr-FR').replace(/[\u00a0\u202f]/g, ' ');
}

module.exports = { MAX_LEVEL, XP_COEFFICIENT, xpForLevel, levelFromXp, progressFor, formatXP };
