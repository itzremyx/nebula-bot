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
