// Migration du schéma `links` : une base créée avant l'ajout de la colonne
// `status` doit rester cohérente après mise à jour du bot.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const { bootstrapConfig } = require('./helpers/bootstrap');

/**
 * Crée une base « legacy » (colonnes id/name/uuid/verified/linked_at, pas de
 * colonne `status`) et renvoie son chemin.
 */
function createLegacyDatabase() {
  const file = path.join(os.tmpdir(), `nebula-legacy-${process.pid}-${Date.now()}.sqlite`);
  const legacy = new DatabaseSync(file);

  legacy.exec(`CREATE TABLE links (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    mc_name TEXT NOT NULL,
    mc_uuid TEXT,
    verified INTEGER NOT NULL DEFAULT 0,
    linked_at TEXT NOT NULL,
    PRIMARY KEY (guild_id, user_id)
  )`);

  legacy.prepare(
    `INSERT INTO links (guild_id, user_id, mc_name, mc_uuid, verified, linked_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run('g-legacy', 'u-mojang', 'Notch', '069a79f444e94726a5befca90e38aaf5', 1, '2024-01-01T00:00:00.000Z');

  legacy.prepare(
    `INSERT INTO links (guild_id, user_id, mc_name, mc_uuid, verified, linked_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run('g-legacy', 'u-cracked', 'Herobrine', 'b50ad385-829d-3141-a216-7e7d7539ba7f', 0, '2024-01-02T00:00:00.000Z');

  // Table mod_actions telle qu'elle existait avant la colonne `reason`.
  legacy.exec(`CREATE TABLE mod_actions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id TEXT NOT NULL,
    moderator_id TEXT NOT NULL,
    action_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`);
  legacy.prepare(
    `INSERT INTO mod_actions (guild_id, moderator_id, action_type, target_id, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run('g-legacy', 'u-staff', 'BAN', 'u-target', '2024-01-03T00:00:00.000Z');

  legacy.close();
  return file;
}

const legacyPath = createLegacyDatabase();
bootstrapConfig({ dbPath: legacyPath });

// Requiert la base APRÈS avoir préparé le fichier : la migration s'exécute au
// chargement du module.
const db = require('../src/utils/database');

test.after(() => {
  try { db.close(); } catch { /* déjà fermée */ }
  for (const suffix of ['', '-journal', '-wal', '-shm']) {
    try { fs.rmSync(`${legacyPath}${suffix}`, { force: true }); } catch { /* handle ouvert */ }
  }
});

test('la colonne status est ajoutée aux bases antérieures', () => {
  const columns = db.db.prepare('PRAGMA table_info(links)').all().map(c => c.name);
  assert.ok(columns.includes('status'), 'colonne status absente après migration');
});

test('une liaison vérifiée par Mojang reste vérifiée après migration', () => {
  const link = db.getLink('g-legacy', 'u-mojang');
  assert.strictEqual(link.status, 'verified');
  assert.strictEqual(link.verified, true);
});

test('une liaison antérieure non vérifiée reste active, pas en attente', () => {
  // Le défaut 'pending' aurait rendu invisibles des liaisons déjà en service.
  const link = db.getLink('g-legacy', 'u-cracked');
  assert.strictEqual(link.status, 'linked');
});

test('les liaisons migrées restent interrogeables par pseudo', () => {
  assert.strictEqual(db.getLinkByMCName('g-legacy', 'Herobrine')?.userId, 'u-cracked');
});

test('la colonne reason est ajoutée aux mod_actions antérieures', () => {
  const columns = db.db.prepare('PRAGMA table_info(mod_actions)').all().map(c => c.name);
  assert.ok(columns.includes('reason'), 'colonne reason absente après migration');
});

test('un dossier antérieur reste lisible, sans raison', () => {
  const action = db.getModAction('g-legacy', 1);
  assert.strictEqual(action.actionType, 'BAN');
  assert.strictEqual(action.targetId, 'u-target');
  assert.strictEqual(action.reason, null);
});
