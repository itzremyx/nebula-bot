const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const config = require('../src/config');

const KEEP = Number(process.env.NEBULA_BACKUP_KEEP || 10);

const ROOT = path.join(__dirname, '..');
const dbPath = path.resolve(ROOT, config.dbPath || 'data/nebula.sqlite');
const backupDir = path.resolve(ROOT, config.backupDir || 'data/backups');

function stamp(date = new Date()) {
  const pad = value => String(value).padStart(2, '0');
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate())
  ].join('-') + '-' + [pad(date.getHours()), pad(date.getMinutes()), pad(date.getSeconds())].join('');
}

function existing() {
  if (!fs.existsSync(backupDir)) return [];
  return fs.readdirSync(backupDir)
    .filter(name => /^nebula-\d{4}-\d{2}-\d{2}-\d{6}(-\d+)?\.sqlite$/.test(name))
    .sort()
    .map(name => path.join(backupDir, name));
}

function targetFor(base) {
  let candidate = path.join(backupDir, `nebula-${base}.sqlite`);
  for (let n = 2; fs.existsSync(candidate); n++) {
    candidate = path.join(backupDir, `nebula-${base}-${n}.sqlite`);
  }
  return candidate;
}

function verify(target) {
  const copy = new DatabaseSync(target);
  try {
    const rows = copy.prepare('PRAGMA integrity_check').all();
    const verdict = rows.map(row => Object.values(row)[0]).join('; ');
    if (verdict !== 'ok') throw new Error(`copie incohérente : ${verdict}`);

    const tables = copy.prepare(
      "SELECT count(*) AS n FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
    ).get();
    if (!tables || Number(tables.n) === 0) throw new Error('copie sans aucune table');
  } finally {
    copy.close();
  }
}

function backup() {
  if (!fs.existsSync(dbPath)) {
    throw new Error(`base introuvable : ${path.relative(ROOT, dbPath)}`);
  }

  fs.mkdirSync(backupDir, { recursive: true });
  const target = targetFor(stamp());

  const db = new DatabaseSync(dbPath);
  try {
    db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
  } finally {
    db.close();
  }

  const bytes = fs.statSync(target).size;

  try {
    verify(target);
  } catch (error) {

    fs.rmSync(target, { force: true });
    throw new Error(`${path.relative(ROOT, target)} rejetée (${error.message})`);
  }

  const files = existing();
  for (const old of files.slice(0, Math.max(0, files.length - KEEP))) {
    fs.rmSync(old, { force: true });
  }

  return { target, bytes, kept: Math.min(files.length, KEEP), removed: Math.max(0, files.length - KEEP) };
}

if (require.main === module) {
  try {
    const { target, bytes, kept, removed } = backup();
    const relative = path.relative(ROOT, target);
    console.log(`Sauvegarde : ${relative} (${(bytes / 1024).toFixed(0)} Ko)`);
    console.log(`Conservées : ${kept}${removed ? `, ${removed} ancienne(s) supprimée(s)` : ''}`);
  } catch (error) {
    console.error(`Sauvegarde impossible : ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { backup, verify, existing, backupDir, dbPath };
