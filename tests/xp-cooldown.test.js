// Cooldown XP des messages : il doit survivre à un redémarrage du bot.
// Régression : la fenêtre vivait uniquement dans une Map mémoire, donc un
// redémarrage réarmait l'anti-spam et permettait de récolter deux fois l'XP.
const test = require('node:test');
const assert = require('node:assert');

const { bootstrapConfig } = require('./helpers/bootstrap');
bootstrapConfig();

const { getMessageCooldown, setMessageCooldown, setGuildFeature, getXP } = require('../src/utils/database');
const leveling = require('../src/events/leveling');
const config = require('../src/config');

const GUILD = 'g-cooldown';
const USER = 'u-cooldown';

test('le cooldown est écrit en base et relu', () => {
  setMessageCooldown(USER, GUILD, 1_000);
  assert.strictEqual(getMessageCooldown(USER, GUILD), 1_000);
  assert.strictEqual(getMessageCooldown('u-inconnu', GUILD), null);
});

test('un redémarrage ne réarme pas le cooldown', () => {
  const cooldown = config.levelingCooldownMs ?? 60000;
  setMessageCooldown(USER, GUILD, 5_000);
  leveling.levelingCooldowns.clear(); // simule un process neuf

  assert.strictEqual(leveling.takeCooldown(USER, GUILD, 5_000 + cooldown - 1), false);
  assert.strictEqual(leveling.takeCooldown(USER, GUILD, 5_000 + cooldown + 1), true);
});

test('la Map mémoire reste prioritaire quand la base est en retard', () => {
  leveling.levelingCooldowns.clear();
  setMessageCooldown(USER, GUILD, 0);

  assert.strictEqual(leveling.takeCooldown(USER, GUILD, 100_000), true);
  // La base a bien été mise à jour : le cooldown s'applique au message suivant.
  assert.strictEqual(getMessageCooldown(USER, GUILD), 100_000);
  assert.strictEqual(leveling.takeCooldown(USER, GUILD, 100_001), false);
});

test('le cooldown ne bloque pas un autre serveur', () => {
  leveling.levelingCooldowns.clear();
  setMessageCooldown(USER, GUILD, 200_000);
  setMessageCooldown(USER, 'g-autre', 0);

  assert.strictEqual(leveling.takeCooldown(USER, 'g-autre', 200_001), true);
});

test('un message en cooldown ne rapporte rien', async () => {
  setGuildFeature(GUILD, 'xp_enabled', 'true');
  leveling.levelingCooldowns.clear();
  setMessageCooldown('u-blocked', GUILD, Date.now());

  await leveling.execute({
    author: { id: 'u-blocked', bot: false },
    guild: { id: GUILD },
    member: null,
    channel: { send: async () => undefined }
  });

  const xp = getXP('u-blocked', GUILD).xp;
  assert.strictEqual(xp, 0);
});

test('pruneCooldowns supprime les traces anciennes et garde les récentes', () => {
  const { takeCommandCooldown, pruneCooldowns, db } = require('../src/utils/database');
  db.prepare('DELETE FROM command_cooldowns').run();
  db.prepare('DELETE FROM xp_message_cooldowns').run();

  const day = 24 * 60 * 60 * 1000;
  const now = 100 * day;

  // Une trace vieille de 30 jours, une de la veille : seule la première part.
  setMessageCooldown('u-vieux', GUILD, now - 30 * day);
  setMessageCooldown('u-recent', GUILD, now - day);
  takeCommandCooldown('u-vieux', GUILD, 'rank', 1000, now - 30 * day);
  takeCommandCooldown('u-recent', GUILD, 'rank', 1000, now - day);

  const pruned = pruneCooldowns(7 * day, now);
  assert.deepStrictEqual(pruned, { commands: 1, messages: 1 });

  assert.strictEqual(getMessageCooldown('u-vieux', GUILD), null);
  assert.strictEqual(getMessageCooldown('u-recent', GUILD), now - day);

  // Une seconde passe ne trouve plus rien : la fonction est idempotente.
  assert.deepStrictEqual(pruneCooldowns(7 * day, now), { commands: 0, messages: 0 });
});
