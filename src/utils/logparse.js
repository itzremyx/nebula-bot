/**
 * Lecture du journal d'exécution (logs/bot.log).
 *
 * Partagé par `site/build-logs.js` (export figé pour une ouverture locale du
 * site) et par le serveur HTTP du bot (/api/logs, /logs-data.js) : un seul
 * analyseur, donc un seul format affiché par les deux chemins.
 *
 * Format produit par src/utils/logger.js : [ISO] [LEVEL] message
 */
const fs = require('node:fs');

const LINE = /^\[([^\]]+)\]\s+\[([A-Z]+)\]\s([\s\S]*)$/;

// Un journal qui tourne des semaines peut peser plusieurs mégaoctets : on ne
// lit que la fin du fichier, largement assez pour la page publique.
const MAX_TAIL_BYTES = 2 * 1024 * 1024;

// Identifiant Discord (flocon) : 17 à 20 chiffres, jamais collé à un autre
// chiffre. Le journal est public, donc un compte ne doit pas y être
// reconnaissable ; quatre chiffres de chaque côté suffisent à suivre une
// même personne d'une ligne à l'autre.
const DISCORD_ID = /(?<!\d)\d{17,20}(?!\d)/g;

/**
 * Tronque les identifiants Discord d'un texte : `1575213853204152524`
 * devient `1575…2524`. Le reste de la ligne est laissé intact.
 */
function redactIds(text) {
  return String(text).replace(DISCORD_ID, (id) => `${id.slice(0, 4)}…${id.slice(-4)}`);
}

/**
 * Découpe le texte du journal en entrées { time, level, message }.
 * Les lignes qui ne suivent pas le format (traces de pile, messages
 * multilignes) sont rattachées à l'entrée précédente au lieu d'être perdues.
 */
function parseLogText(text) {
  const entries = [];

  for (const raw of String(text).split(/\r?\n/)) {
    if (!raw.trim()) continue;
    const match = raw.match(LINE);
    if (match) {
      entries.push({ time: match[1], level: match[2], message: match[3] });
    } else if (entries.length) {
      entries[entries.length - 1].message += '\n' + raw;
    }
  }

  return entries;
}

/**
 * Construit la charge utile lue par site/logs.html (window.NEBULA_LOGS).
 * `limit` > 0 ne garde que les dernières entrées.
 */
function buildLogPayload(text, { limit = 0, source = 'logs/bot.log', generatedAt } = {}) {
  // Le caviardage précède la découpe : compter les entrées puis masquer
  // reviendrait au même, mais l'ordre évite qu'un futur filtre s'appuie sur
  // un identifiant en clair.
  let entries = parseLogText(text).map((entry) => ({ ...entry, message: redactIds(entry.message) }));
  if (limit > 0) entries = entries.slice(-limit);

  const counts = entries.reduce((acc, entry) => {
    acc[entry.level] = (acc[entry.level] || 0) + 1;
    return acc;
  }, {});

  return {
    generatedAt: generatedAt || new Date().toISOString(),
    source,
    totalLines: entries.length,
    first: entries.length ? entries[0].time : null,
    last: entries.length ? entries[entries.length - 1].time : null,
    counts,
    entries
  };
}

/**
 * Lit la fin du fichier de journal. Fichier absent (premier lancement) :
 * texte vide, la page affiche simplement zéro entrée.
 */
function readLogTail(file) {
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    return '';
  }
  if (!stat.isFile() || stat.size <= 0) return '';

  const start = Math.max(0, stat.size - MAX_TAIL_BYTES);
  const length = stat.size - start;
  const buffer = Buffer.alloc(length);

  const fd = fs.openSync(file, 'r');
  try {
    fs.readSync(fd, buffer, 0, length, start);
  } finally {
    fs.closeSync(fd);
  }

  const text = buffer.toString('utf8');
  if (start === 0) return text;

  // Première ligne probablement coupée en plein milieu : on la jette.
  const firstBreak = text.indexOf('\n');
  return firstBreak === -1 ? '' : text.slice(firstBreak + 1);
}

/**
 * Charge utile complète depuis un fichier de journal.
 */
function readLogPayload(file, options = {}) {
  return buildLogPayload(readLogTail(file), options);
}

/**
 * Script chargé par site/logs.html : `window.NEBULA_LOGS = {...}`.
 */
function renderLogScript(payload) {
  return [
    '// Généré depuis logs/bot.log — ne pas modifier à la main.',
    'window.NEBULA_LOGS = ' + JSON.stringify(payload, null, 2) + ';',
    ''
  ].join('\n');
}

module.exports = {
  MAX_TAIL_BYTES,
  redactIds,
  parseLogText,
  buildLogPayload,
  readLogTail,
  readLogPayload,
  renderLogScript
};
