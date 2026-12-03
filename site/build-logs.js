// Génère site/logs-data.js depuis logs/bot.log.
// Sert d'export figé quand le site est ouvert en local, sans le bot : le
// serveur HTTP du bot (/logs-data.js) fournit les mêmes données en direct.
// Usage : node site/build-logs.js [--limit 500]

const fs = require('fs');
const path = require('path');
const { readLogPayload, renderLogScript } = require('../src/utils/logparse');

const ROOT = path.resolve(__dirname, '..');
const SOURCE = path.join(ROOT, 'logs', 'bot.log');
const TARGET = path.join(__dirname, 'logs-data.js');

function main() {
  const limitArg = process.argv.indexOf('--limit');
  const limit = limitArg !== -1 ? Number(process.argv[limitArg + 1]) : 0;

  const payload = readLogPayload(SOURCE, {
    limit: Number.isInteger(limit) && limit > 0 ? limit : 0,
    source: 'logs/bot.log'
  });

  const counts = Object.entries(payload.counts)
    .map(([level, count]) => `${level}:${count}`)
    .join(', ');

  fs.writeFileSync(TARGET, renderLogScript(payload), 'utf8');
  console.log(`[build-logs] ${payload.totalLines} entrées écrites dans site/logs-data.js (${counts || 'aucune'})`);
}

main();
