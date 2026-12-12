const fs = require('node:fs');

const LINE = /^\[([^\]]+)\]\s+\[([A-Z]+)\]\s([\s\S]*)$/;

const MAX_TAIL_BYTES = 2 * 1024 * 1024;

const DISCORD_ID = /(?<!\d)\d{17,20}(?!\d)/g;

function redactIds(text) {
  return String(text).replace(DISCORD_ID, (id) => `${id.slice(0, 4)}…${id.slice(-4)}`);
}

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

function buildLogPayload(text, { limit = 0, source = 'logs/bot.log', generatedAt } = {}) {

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

  const firstBreak = text.indexOf('\n');
  return firstBreak === -1 ? '' : text.slice(firstBreak + 1);
}

function readLogPayload(file, options = {}) {
  return buildLogPayload(readLogTail(file), options);
}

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
