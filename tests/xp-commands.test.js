// Commandes staff de gestion de l'XP : /xp-give, /xp-reset, /xp-set.
const test = require('node:test');
const assert = require('node:assert');

const { bootstrapConfig } = require('./helpers/bootstrap');
bootstrapConfig();

const db = require('../src/utils/database');
const { fakeGuild, fakeUser, fakeInteraction } = require('./helpers/fakes');
const { PermissionFlagsBits } = require('discord.js');

const GUILD_ID = 'g-xpstaff';
const TARGET = 'u-target';

const give = require('../src/commands/moderation/xp-give');
const reset = require('../src/commands/moderation/xp-reset');
const set = require('../src/commands/moderation/xp-set');

function makeInteraction(options, permissions = ['ManageGuild']) {
  const guild = fakeGuild({ id: GUILD_ID });
  const user = fakeUser('u-staff');
  return fakeInteraction({
    command: 'xp',
    user,
    guild,
    channel: guild.channels.cache.first(),
    options,
    permissions
  });
}

test.beforeEach(() => {
  db.db.prepare('DELETE FROM xp WHERE guild_id = ?').run(GUILD_ID);
});
test.after(() => {
  db.db.prepare('DELETE FROM xp WHERE guild_id = ?').run(GUILD_ID);
});

test('les trois commandes ont un nom et une description valides', () => {
  for (const command of [give, reset, set]) {
    const json = command.data.toJSON();
    assert.ok(json.name && json.name.length <= 32, `${json.name} trop long`);
    assert.ok(json.description && json.description.length <= 100, `${json.name} : description trop longue`);
    assert.strictEqual(json.default_member_permissions, String(PermissionFlagsBits.ManageGuild));
  }
});

test('/xp-give ajoute de l\'XP', async () => {
  const channel = makeInteraction({
    membre: fakeUser(TARGET),
    montant: 250
  });
  await give.execute(channel);

  assert.strictEqual(db.getXP(TARGET, GUILD_ID).xp, 250);
  assert.strictEqual(channel.replies.length, 1);
  assert.ok(channel.replies[0].embeds[0].data.description.includes('`250`'));
});

test('/xp-give accepte un montant négatif et ne descend pas sous zéro', async () => {
  db.addXP(TARGET, GUILD_ID, 100);

  const interaction = makeInteraction({ membre: fakeUser(TARGET), montant: -500 });
  await give.execute(interaction);

  assert.strictEqual(db.getXP(TARGET, GUILD_ID).xp, 0);
});

test('/xp-give refuse un membre sans permission', async () => {
  const interaction = makeInteraction({ membre: fakeUser(TARGET), montant: 100 }, []);
  await give.execute(interaction);

  assert.strictEqual(interaction.replies[0].embeds[0].data.title, `❌ Tu n'as pas la permission d'utiliser cette commande.`);
  assert.strictEqual(db.getXP(TARGET, GUILD_ID).xp, 0);
});

test('/xp-reset remet à zéro et rappelle l\'ancienne valeur', async () => {
  db.addXP(TARGET, GUILD_ID, 777);

  const interaction = makeInteraction({ membre: fakeUser(TARGET) });
  await reset.execute(interaction);

  assert.strictEqual(db.getXP(TARGET, GUILD_ID).xp, 0);
  const fields = interaction.replies[0].embeds[0].data.fields;
  const avant = fields.find(f => f.name === 'Avant');
  assert.ok(avant.value.includes('`777`'), `champ Avant = ${avant.value}`);
});

test('/xp-set fixe une valeur absolue et recalcule le niveau', async () => {
  db.addXP(TARGET, GUILD_ID, 10);

  const interaction = makeInteraction({ membre: fakeUser(TARGET), valeur: 2025 });
  await set.execute(interaction);

  const result = db.getXP(TARGET, GUILD_ID);
  assert.strictEqual(result.xp, 2025);
  assert.strictEqual(result.level, 10, '2025 XP correspond au niveau 10');
});

test('/xp-set laisse le cooldown des messages intact', async () => {
  const before = db.getMessageCooldown(TARGET, GUILD_ID);
  db.addXP(TARGET, GUILD_ID, 5);

  const interaction = makeInteraction({ membre: fakeUser(TARGET), valeur: 5000 });
  await set.execute(interaction);

  assert.strictEqual(db.getMessageCooldown(TARGET, GUILD_ID), before);
});

test('/xp-reset refuse un membre sans permission', async () => {
  db.addXP(TARGET, GUILD_ID, 300);

  const interaction = makeInteraction({ membre: fakeUser(TARGET) }, []);
  await reset.execute(interaction);

  assert.strictEqual(db.getXP(TARGET, GUILD_ID).xp, 300, 'rien ne doit être effacé');
});
