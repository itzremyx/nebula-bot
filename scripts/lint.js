#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');

const SKIP = new Set(['node_modules', '.git', 'graphify-out', 'data', 'logs', 'backups']);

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
