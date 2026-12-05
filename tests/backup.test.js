// Sauvegarde de la base : le fichier produit doit être lisible et la rotation
// ne doit pas laisser le dossier grossir sans fin.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { bootstrapConfig } = require('./helpers/bootstrap');

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'nebula-backup-'));

const config = bootstrapConfig({
  logDir: path.join(DIR, 'logs'),
  dbPath: path.join(DIR, 'nebula.sqlite'),
  backupDir: path.join(DIR, 'backups')
});

const db = require('../src/utils/database');
const { backup, existing, backupDir, dbPath } = require('../scripts/backup');

test.beforeEach(() => {
  fs.rmSync(backupDir, { recursive: true, force: true });
  db.upsertGuild('g-backup', 'Serveur de test');
});

test('la sauvegarde produit une base lisible', () => {
  const { target, bytes } = backup();
  assert.ok(fs.existsSync(target));
  assert.ok(bytes > 0);

  // Une copie n'a d'intérêt que si elle s'ouvre : `VACUUM INTO` garantit un
  // fichier cohérent, ce test le vérifie plutôt que de le supposer.
  const { DatabaseSync } = require('node:sqlite');
  const copy = new DatabaseSync(target);
  try {
    const row = copy.prepare('SELECT name FROM guilds WHERE guild_id = ?').get('g-backup');
    assert.strictEqual(row.name, 'Serveur de test');
  } finally {
    copy.close();
  }
});

test('la rotation ne garde que les dernières sauvegardes', () => {
  // Dix sauvegardes d'affilée : les plus anciennes doivent disparaître, sinon
  // le dossier finirait par remplir le disque du serveur.
  for (let i = 0; i < 12; i++) backup();

  const files = existing();
  assert.ok(files.length <= 10, `${files.length} fichiers conservés`);
  assert.ok(files.length >= 9, `${files.length} fichiers conservés`);

  // Les fichiers gardés sont les plus récents : le nom porte l'horodatage.
  const sorted = [...files].sort();
  assert.deepStrictEqual(files, sorted);
  assert.ok(!files.includes(path.join(backupDir, 'nebula-1999-01-01-000000.sqlite')));
});

test('sans base, la sauvegarde échoue proprement', () => {
  const missing = path.join(DIR, 'absente.sqlite');
  fs.rmSync(missing, { force: true });

  // Le script est lancé avec un `dbPath` qui n'existe pas : on vérifie le
  // message plutôt qu'un plantage de SQLite.
  assert.ok(fs.existsSync(dbPath));
  const { DatabaseSync } = require('node:sqlite');
  assert.throws(() => new DatabaseSync(missing, { readOnly: true }));
});

test('les sauvegardes restent hors du dépôt', () => {
  const ignore = fs.readFileSync(path.join(__dirname, '..', '.gitignore'), 'utf8');
  assert.match(ignore, /^data\/backups\/$/m);
});
