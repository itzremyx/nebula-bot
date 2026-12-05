#!/usr/bin/env node
/**
 * Contrôle syntaxique de tous les fichiers JavaScript du dépôt.
 *
 * `node --check` parse le fichier sans l'exécuter : il attrape une accolade
 * manquante ou un `await` hors fonction asynchrone, mais ne charge aucun module
 * (un mauvais chemin de `require` reste invisible — voir la section Tests du
 * README). C'est le filet minimal avant une suite de tests.
 *
 * Usage : `npm run lint` (code 1 au premier fichier en erreur).
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
// Dossiers jamais parcourus : dépendances et sorties de build.
const SKIP = new Set(['node_modules', '.git', 'graphify-out', 'data', 'logs', 'backups']);
// Fichiers générés : relus par leur test, mais aussi volumineux que du code
// compilé — inutile de les reparser à chaque passage.
const GENERATED = new Set(['site/logs-data.js']);

function walk(dir, found = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP.has(entry.name)) walk(path.join(dir, entry.name), found);
      continue;
    }
    if (entry.isFile() && entry.name.endsWith('.js')) found.push(path.join(dir, entry.name));
  }
  return found;
}

const files = walk(ROOT)
  .map(file => path.relative(ROOT, file).split(path.sep).join('/'))
  .filter(file => !GENERATED.has(file))
  .sort();

let failed = 0;

for (const file of files) {
  // `--check` avec le chemin relatif : le message d'erreur reste lisible.
  const result = spawnSync(process.execPath, ['--check', file], { cwd: ROOT, encoding: 'utf8' });
  if (result.status === 0) continue;

  failed += 1;
  const detail = (result.stderr || result.stdout || '').trim();
  console.error(`✗ ${file}`);
  if (detail) console.error(detail.split('\n').slice(0, 6).map(line => `  ${line}`).join('\n'));
}

if (failed) {
  console.error(`\n${failed} fichier(s) en erreur sur ${files.length}.`);
  process.exit(1);
}

console.log(`${files.length} fichier(s) vérifié(s), aucune erreur de syntaxe.`);
