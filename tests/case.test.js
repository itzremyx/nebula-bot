// Commande /case : lecture des dossiers de modération (table mod_actions),
// qui n'était jusqu'ici qu'écrite.
const test = require('node:test');
const assert = require('node:assert');
const { PermissionFlagsBits } = require('discord.js');

const { bootstrapConfig } = require('./helpers/bootstrap');
bootstrapConfig();

const db = require('../src/utils/database');
const { fakeGuild, fakeUser, fakeInteraction } = require('./helpers/fakes');

const GUILD_ID = 'g-case';
const OTHER_GUILD_ID = 'g-case-bis';
const STAFF = 'u-case-staff';
const TARGET = 'u-case-target';

const command = require('../src/commands/moderation/case');

function makeInteraction(options, permissions = ['ModerateMembers']) {
  const guild = fakeGuild({ id: GUILD_ID });
  const user = fakeUser(STAFF);
  return fakeInteraction({
    command: 'case',
    user,
    guild,
    channel: guild.channels.cache.first(),
    options,
    permissions
  });
}

function wipe() {
  db.db.prepare('DELETE FROM mod_actions WHERE guild_id IN (?, ?)').run(GUILD_ID, OTHER_GUILD_ID);
}

test.beforeEach(wipe);
test.after(wipe);

test('la commande déclare une permission et deux options facultatives', () => {
  const json = command.data.toJSON();
  assert.strictEqual(json.name, 'case');
  assert.ok(json.description.length <= 100);
  assert.strictEqual(json.default_member_permissions, String(PermissionFlagsBits.ModerateMembers));

  const names = json.options.map(option => option.name);
  assert.deepStrictEqual(names.sort(), ['dossier', 'membre']);
  assert.ok(json.options.every(option => option.required !== true), 'aucune option ne doit être imposée');
});

test('recordModAction retourne un numéro de dossier et conserve la raison', () => {
  const id = db.recordModAction(GUILD_ID, STAFF, 'BAN', TARGET, 'raid');

  assert.strictEqual(typeof id, 'number');
  assert.ok(id > 0);

  const action = db.getModAction(GUILD_ID, id);
  assert.strictEqual(action.id, id);
  assert.strictEqual(action.actionType, 'BAN');
  assert.strictEqual(action.targetId, TARGET);
  assert.strictEqual(action.moderatorId, STAFF);
  assert.strictEqual(action.reason, 'raid');
  assert.ok(!Number.isNaN(new Date(action.createdAt).getTime()));
});

test('une raison absente reste nulle plutôt que la chaîne « undefined »', () => {
  const id = db.recordModAction(GUILD_ID, STAFF, 'KICK', TARGET);

  assert.strictEqual(db.getModAction(GUILD_ID, id).reason, null);
});

test('getModAction ne franchit pas la frontière des serveurs', () => {
  const id = db.recordModAction(OTHER_GUILD_ID, STAFF, 'WARN', TARGET, 'hors serveur');

  assert.strictEqual(db.getModAction(GUILD_ID, id), null);
  assert.ok(db.getModAction(OTHER_GUILD_ID, id));
});

test('getModActionsFor trie du plus récent au plus ancien et limite', () => {
  const first = db.recordModAction(GUILD_ID, STAFF, 'WARN', TARGET, 'un');
  const second = db.recordModAction(GUILD_ID, STAFF, 'TIMEOUT', TARGET, 'deux');
  db.recordModAction(GUILD_ID, STAFF, 'KICK', 'u-autre', 'autre cible');

  const history = db.getModActionsFor(GUILD_ID, TARGET, 5);
  assert.deepStrictEqual(history.map(entry => entry.id), [second, first]);
  assert.strictEqual(history[0].reason, 'deux');

  assert.strictEqual(db.getModActionsFor(GUILD_ID, TARGET, 1).length, 1);
});

test('/case affiche un dossier par son numéro', async () => {
  const id = db.recordModAction(GUILD_ID, STAFF, 'BAN', TARGET, 'publicité');

  const interaction = makeInteraction({ dossier: id });
  await command.execute(interaction);

  assert.strictEqual(interaction.replies.length, 1);
  const embed = interaction.replies[0].embeds[0].toJSON();
  assert.strictEqual(embed.title, `Dossier #${id}`);

  const fields = Object.fromEntries(embed.fields.map(field => [field.name, field.value]));
  assert.strictEqual(fields.Action, 'Bannissement');
  assert.strictEqual(fields.Cible, `<@${TARGET}>`);
  assert.strictEqual(fields.Modérateur, `<@${STAFF}>`);
  assert.strictEqual(fields.Raison, 'publicité');
});

test('/case signale un dossier inconnu', async () => {
  const interaction = makeInteraction({ dossier: 999_999 });
  await command.execute(interaction);

  const embed = interaction.replies[0].embeds[0].toJSON();
  assert.match(embed.title, /Dossier introuvable/);
  assert.strictEqual(interaction.replies[0].ephemeral, true);
});

test('/case liste les derniers dossiers d\'un membre', async () => {
  db.recordModAction(GUILD_ID, STAFF, 'WARN', TARGET, 'spam');
  db.recordModAction(GUILD_ID, STAFF, 'TIMEOUT', TARGET, 'récidive');

  const interaction = makeInteraction({ membre: fakeUser(TARGET) });
  await command.execute(interaction);

  const embed = interaction.replies[0].embeds[0].toJSON();
  assert.match(embed.title, /Dossiers de/);
  assert.strictEqual(embed.fields.length, 2);
  assert.match(embed.fields[0].name, /Timeout/);
  assert.match(embed.fields[0].value, /récidive/);
});

test('/case annonce un historique vide', async () => {
  const interaction = makeInteraction({ membre: fakeUser('u-sans-dossier') });
  await command.execute(interaction);

  const embed = interaction.replies[0].embeds[0].toJSON();
  assert.match(embed.description, /aucun dossier/i);
});

test('/case exige un numéro ou un membre', async () => {
  const interaction = makeInteraction({});
  await command.execute(interaction);

  assert.strictEqual(interaction.replies[0].ephemeral, true);
  const embed = interaction.replies[0].embeds[0].toJSON();
  assert.match(embed.title, /Option manquante/);
  assert.match(embed.description, /numéro de dossier ou un membre/);
});

test('/case affiche un salon pour une purge, pas une mention de membre', async () => {
  const id = db.recordModAction(GUILD_ID, STAFF, 'PURGE', 'c-salon', '12 message(s) supprimé(s)');

  const interaction = makeInteraction({ dossier: id });
  await command.execute(interaction);

  const fields = Object.fromEntries(
    interaction.replies[0].embeds[0].toJSON().fields.map(field => [field.name, field.value])
  );
  assert.strictEqual(fields.Cible, '<#c-salon>');
  assert.strictEqual(fields.Action, 'Purge de messages');
});

test('/case refuse un membre sans permission', async () => {
  const interaction = makeInteraction({ dossier: 1 }, []);
  await command.execute(interaction);

  assert.strictEqual(interaction.replies[0].ephemeral, true);
  assert.match(interaction.replies[0].embeds[0].toJSON().title, /permission/);
});
