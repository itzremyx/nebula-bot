// Rotation des journaux : sans plafond, `logs/bot.log` grossissait sans fin sur
// le disque du serveur (une ligne par commande, pour toujours).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { bootstrapConfig } = require('./helpers/bootstrap');

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'nebula-rotation-'));
bootstrapConfig({ logDir: DIR });

const logger = require('../src/utils/logger');

const BOT_LOG = path.join(DIR, 'bot.log');
const ARCHIVE = `${BOT_LOG}.1`;

test.beforeEach(() => {
  fs.rmSync(BOT_LOG, { force: true });
  fs.rmSync(ARCHIVE, { force: true });
});

test('un journal sous le plafond n\'est pas archivé', () => {
  fs.writeFileSync(BOT_LOG, 'ligne existante\n', 'utf8');
  logger.info('une ligne de plus');

  assert.ok(!fs.existsSync(ARCHIVE));
  const text = fs.readFileSync(BOT_LOG, 'utf8');
  assert.match(text, /ligne existante/);
  assert.match(text, /\[INFO\] une ligne de plus/);
});

test('un journal au-delà du plafond est archivé puis réécrit', () => {
  // 5 Mo de remplissage : au-delà du plafond, la rotation bascule le fichier en
  // `.1` et repart d'un fichier neuf.
  fs.writeFileSync(BOT_LOG, 'x'.repeat(5 * 1024 * 1024 + 1), 'utf8');
  logger.info('après rotation');

  assert.ok(fs.existsSync(ARCHIVE), 'l\'ancien journal doit être conservé');
  assert.ok(fs.statSync(ARCHIVE).size > 5 * 1024 * 1024);

  const fresh = fs.readFileSync(BOT_LOG, 'utf8');
  assert.match(fresh, /\[INFO\] après rotation/);
  assert.ok(fresh.length < 1000, `le journal neuf doit être court (${fresh.length} o)`);
});

test('une seule archive est conservée', () => {
  for (let i = 0; i < 3; i++) {
    fs.writeFileSync(BOT_LOG, 'y'.repeat(5 * 1024 * 1024 + 1), 'utf8');
    logger.warn(`tour ${i}`);
  }

  // Deux fichiers par journal au maximum : le courant et un archivé. Sans cela
  // les archives rempliraient le disque à la place du journal.
  const files = fs.readdirSync(DIR).filter(name => name.startsWith('bot.log'));
  assert.deepStrictEqual(files.sort(), ['bot.log', 'bot.log.1']);
});

test('le journal de modération suit la même règle', () => {
  const modLog = path.join(DIR, 'moderation.log');
  const modArchive = `${modLog}.1`;

  fs.writeFileSync(modLog, 'z'.repeat(5 * 1024 * 1024 + 1), 'utf8');
  logger.mod('/ban appliqué');

  assert.ok(fs.existsSync(modArchive));
  assert.match(fs.readFileSync(modLog, 'utf8'), /\[MOD\] \/ban appliqué/);
});
