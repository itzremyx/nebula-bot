const test = require('node:test');
const assert = require('node:assert');
const { Collection } = require('discord.js');

const { bootstrapConfig } = require('./helpers/bootstrap');

const LOG_DIR = require('node:fs').mkdtempSync(
  require('node:path').join(require('node:os').tmpdir(), 'nebula-extra-logs-')
);
bootstrapConfig({ logDir: LOG_DIR });

const db = require('../src/utils/database');
const { fakeGuild, fakeUser, fakeChannel, fakeInteraction } = require('./helpers/fakes');

const unban = require('../src/commands/moderation/unban');
const untimeout = require('../src/commands/moderation/untimeout');
const warns = require('../src/commands/moderation/warns');

const MODERATOR = fakeUser('100000000000000010');
const TARGET = fakeUser('100000000000000001');

let counter = 0;
function guild() {
  const g = fakeGuild({ id: `g-extra-${++counter}` });
  g.members.cache = new Collection();
  g.bans = { removed: [], remove: async (...args) => { g.bans.removed.push(args); } };
  g.bans.fetch = async () => new Collection();
  return g;
}

function interactionFor(command, g, { permissions = ['Administrator'], options = {} } = {}) {
  return fakeInteraction({
    command,
    user: MODERATOR,
    guild: g,
    channel: fakeChannel(),
    options,
    permissions
  });
}

function firstTitle(interaction) {
  return interaction.replies[0]?.embeds?.[0]?.data?.title;
}

function fieldValue(interaction, name) {
  const last = interaction.replies[interaction.replies.length - 1];
  const fields = last?.embeds?.[0]?.data?.fields ?? [];
  return fields.find(f => f.name === name)?.value;
}

test('/unban refuse sans la permission', async () => {
  const g = guild();
  const interaction = interactionFor('unban', g, { permissions: [], options: { id: TARGET.id } });
  await unban.execute(interaction);

  assert.match(firstTitle(interaction), /❌/);
  assert.equal(g.bans.removed.length, 0);
});

test('/unban refuse un identifiant mal formé', async () => {
  const g = guild();
  const interaction = interactionFor('unban', g, { permissions: ['BanMembers'], options: { id: 'abc' } });
  await unban.execute(interaction);

  assert.match(firstTitle(interaction), /❌/);
  assert.equal(g.bans.removed.length, 0);
});

test('/unban signale un utilisateur non banni', async () => {
  const g = guild();
  const interaction = interactionFor('unban', g, { permissions: ['BanMembers'], options: { id: TARGET.id } });
  await unban.execute(interaction);

  assert.match(firstTitle(interaction), /pas banni/);
  assert.equal(g.bans.removed.length, 0);
});

test('/unban débannit et enregistre l’action', async () => {
  const g = guild();
  g.bans.fetch = async () => new Collection([[TARGET.id, { user: TARGET }]]);

  const interaction = interactionFor('unban', g, {
    permissions: ['BanMembers'],
    options: { id: TARGET.id, raison: 'appel accepté' }
  });
  await unban.execute(interaction);

  assert.equal(g.bans.removed[0][0], TARGET.id);
  assert.equal(fieldValue(interaction, 'Raison'), 'appel accepté');
  const actions = db.getModActionsFor(g.id, TARGET.id, 5);
  assert.equal(actions[0].actionType, 'UNBAN');
});

test('/untimeout refuse sans la permission', async () => {
  const g = guild();
  const interaction = interactionFor('untimeout', g, { permissions: [], options: { membre: TARGET } });
  await untimeout.execute(interaction);

  assert.match(firstTitle(interaction), /❌/);
});

test('/untimeout signale un membre absent du serveur', async () => {
  const g = guild();
  const interaction = interactionFor('untimeout', g, {
    permissions: ['ModerateMembers'],
    options: { membre: TARGET }
  });
  await untimeout.execute(interaction);

  assert.match(firstTitle(interaction), /pas sur le serveur/);
});

test('/untimeout refuse un administrateur', async () => {
  const g = guild();
  const member = {
    id: TARGET.id,
    permissions: { has: p => p === 'Administrator' },
    timeout: async () => { member.timedOut = true; }
  };
  g.members.cache = new Collection([[TARGET.id, member]]);

  const interaction = interactionFor('untimeout', g, {
    permissions: ['ModerateMembers'],
    options: { membre: TARGET }
  });
  await untimeout.execute(interaction);

  assert.match(firstTitle(interaction), /administrateur/);
  assert.equal(member.timedOut, undefined);
});

test('/untimeout lève le timeout et enregistre l’action', async () => {
  const g = guild();
  const member = {
    id: TARGET.id,
    permissions: { has: () => false },
    timeout: async (ms, reason) => { member.args = { ms, reason }; }
  };
  g.members.cache = new Collection([[TARGET.id, member]]);

  const interaction = interactionFor('untimeout', g, {
    permissions: ['ModerateMembers'],
    options: { membre: TARGET, raison: 'erreur' }
  });
  await untimeout.execute(interaction);

  assert.deepEqual(member.args, { ms: null, reason: 'erreur' });
  assert.equal(db.getModActionsFor(g.id, TARGET.id, 5)[0].actionType, 'UNTIMEOUT');
});

test('/warns refuse sans la permission', async () => {
  const g = guild();
  const interaction = interactionFor('warns', g, { permissions: [], options: { membre: TARGET } });
  await warns.execute(interaction);

  assert.match(firstTitle(interaction), /❌/);
});

test('/warns annonce l’absence d’avertissement', async () => {
  const g = guild();
  const interaction = interactionFor('warns', g, {
    permissions: ['ModerateMembers'],
    options: { membre: TARGET }
  });
  await warns.execute(interaction);

  assert.match(interaction.replies[0].embeds[0].data.description, /aucun avertissement/);
});

test('/warns liste chaque avertissement', async () => {
  const g = guild();
  db.addWarn(g.id, TARGET.id, {
    id: 'w-1', moderatorId: MODERATOR.id, reason: 'spam', timestamp: new Date().toISOString(), channelId: 'c-1'
  });
  db.addWarn(g.id, TARGET.id, {
    id: 'w-2', moderatorId: MODERATOR.id, reason: 'insultes', timestamp: new Date().toISOString(), channelId: 'c-1'
  });

  const interaction = interactionFor('warns', g, {
    permissions: ['ModerateMembers'],
    options: { membre: TARGET }
  });
  await warns.execute(interaction);

  const fields = interaction.replies[0].embeds[0].data.fields;
  assert.equal(fields.length, 2);
  assert.match(fields[1].value, /insultes/);
});
