// Auto-rôles à l'arrivée : le bug d'origine était qu'ils n'étaient donnés
// que par le panneau /setup, jamais dans guildMemberAdd.
const test = require('node:test');
const assert = require('node:assert');
const { Collection } = require('discord.js');

const { bootstrapConfig } = require('./helpers/bootstrap');
bootstrapConfig();

const db = require('../src/utils/database');
const { fakeGuild, fakeUser, fakeRole } = require('./helpers/fakes');
const { applyAutoRoles } = require('../src/utils/roles');

const GUILD_ID = 'g-autorole';

function makeMember(guild, roleIds = []) {
  const cache = new Collection(roleIds.map(id => [id, { id }]));
  const added = [];
  return {
    id: 'u-new',
    guild,
    user: fakeUser('u-new'),
    roles: {
      cache,
      add: async role => { added.push(role.id); cache.set(role.id, role); }
    },
    added
  };
}

test.beforeEach(() => {
  db.db.prepare('DELETE FROM auto_roles WHERE guild_id = ?').run(GUILD_ID);
});
test.after(() => {
  db.db.prepare('DELETE FROM auto_roles WHERE guild_id = ?').run(GUILD_ID);
});

test('sans auto-rôle configuré, rien n\'est ajouté', async () => {
  const guild = fakeGuild({ id: GUILD_ID });
  const member = makeMember(guild);

  const granted = await applyAutoRoles(member);
  assert.deepStrictEqual(granted, []);
  assert.deepStrictEqual(member.added, []);
});

test('un auto-rôle configuré est donné à l\'arrivée', async () => {
  const guild = fakeGuild({ id: GUILD_ID, botPosition: 99 });
  guild.roles.cache.set('r-welcome', fakeRole('r-welcome', { name: 'Bienvenue', position: 10 }));
  db.toggleAutoRole(GUILD_ID, 'r-welcome');

  const member = makeMember(guild);
  const granted = await applyAutoRoles(member);

  assert.deepStrictEqual(granted.map(r => r.id), ['r-welcome']);
  assert.deepStrictEqual(member.added, ['r-welcome']);
});

test('plusieurs auto-rôles sont tous donnés', async () => {
  const guild = fakeGuild({ id: GUILD_ID, botPosition: 99 });
  guild.roles.cache.set('r-1', fakeRole('r-1', { position: 10 }));
  guild.roles.cache.set('r-2', fakeRole('r-2', { position: 20 }));
  db.toggleAutoRole(GUILD_ID, 'r-1');
  db.toggleAutoRole(GUILD_ID, 'r-2');

  const member = makeMember(guild);
  const granted = await applyAutoRoles(member);

  assert.deepStrictEqual(granted.map(r => r.id).sort(), ['r-1', 'r-2']);
});

test('un rôle déjà porté n\'est pas re-ajouté', async () => {
  const guild = fakeGuild({ id: GUILD_ID, botPosition: 99 });
  guild.roles.cache.set('r-1', fakeRole('r-1', { position: 10 }));
  db.toggleAutoRole(GUILD_ID, 'r-1');

  const member = makeMember(guild, ['r-1']);
  const granted = await applyAutoRoles(member);

  assert.deepStrictEqual(granted, []);
  assert.deepStrictEqual(member.added, []);
});

test('un rôle au-dessus du bot est ignoré sans crash', async () => {
  const guild = fakeGuild({ id: GUILD_ID, botPosition: 5 });
  guild.roles.cache.set('r-high', fakeRole('r-high', { position: 500 }));
  guild.roles.cache.set('r-ok', fakeRole('r-ok', { position: 4 }));
  db.toggleAutoRole(GUILD_ID, 'r-high');
  db.toggleAutoRole(GUILD_ID, 'r-ok');

  const member = makeMember(guild);
  const granted = await applyAutoRoles(member);

  assert.deepStrictEqual(granted.map(r => r.id), ['r-ok']);
  assert.ok(!member.added.includes('r-high'), 'le rôle trop haut ne doit pas être tenté');
});

test('un rôle supprimé du serveur est ignoré', async () => {
  const guild = fakeGuild({ id: GUILD_ID });
  db.toggleAutoRole(GUILD_ID, 'r-disparu');

  const member = makeMember(guild);
  const granted = await applyAutoRoles(member);

  assert.deepStrictEqual(granted, []);
});

test('sans permission Gérer les rôles, rien n\'est tenté', async () => {
  const guild = fakeGuild({ id: GUILD_ID, botPosition: 99 });
  guild.roles.cache.set('r-1', fakeRole('r-1', { position: 10 }));
  guild.members.me.permissions.has = () => false;
  db.toggleAutoRole(GUILD_ID, 'r-1');

  const member = makeMember(guild);
  const granted = await applyAutoRoles(member);

  assert.deepStrictEqual(granted, []);
});

test('un échec d\'ajout n\'interrompt pas les autres rôles', async () => {
  const guild = fakeGuild({ id: GUILD_ID, botPosition: 99 });
  guild.roles.cache.set('r-bad', fakeRole('r-bad', { position: 10 }));
  guild.roles.cache.set('r-good', fakeRole('r-good', { position: 20 }));
  db.toggleAutoRole(GUILD_ID, 'r-bad');
  db.toggleAutoRole(GUILD_ID, 'r-good');

  const member = makeMember(guild);
  const originalAdd = member.roles.add;
  member.roles.add = async role => {
    if (role.id === 'r-bad') throw new Error('permissions manquantes');
    return originalAdd(role);
  };

  const granted = await applyAutoRoles(member);
  assert.deepStrictEqual(granted.map(r => r.id), ['r-good']);
});

test('guildMemberAdd applique les auto-rôles et poste le message d\'accueil', async () => {
  const guild = fakeGuild({ id: GUILD_ID, botPosition: 99 });
  guild.roles.cache.set('r-welcome', fakeRole('r-welcome', { position: 10 }));
  db.toggleAutoRole(GUILD_ID, 'r-welcome');

  const sent = [];
  const channel = {
    id: 'c-welcome',
    isTextBased: () => true,
    send: async payload => { sent.push(payload); return {}; }
  };
  guild.channels.cache.set(channel.id, channel);
  guild.channels.fetch = async () => channel;
  db.setWelcomeChannel(GUILD_ID, channel.id);

  const member = makeMember(guild);
  const welcome = require('../src/events/welcome.js');
  await welcome.execute(member);

  assert.deepStrictEqual(member.added, ['r-welcome'], 'auto-rôle manquant');
  assert.strictEqual(sent.length, 1, 'message de bienvenue non envoyé');
  assert.ok(sent[0].embeds?.length === 1, 'embed de bienvenue manquant');
});

test('le message d\'accueil part même sans auto-rôle', async () => {
  const guild = fakeGuild({ id: GUILD_ID });
  const sent = [];
  const channel = {
    id: 'c-welcome-2',
    isTextBased: () => true,
    send: async payload => { sent.push(payload); return {}; }
  };
  guild.channels.cache.set(channel.id, channel);
  guild.channels.fetch = async () => channel;
  db.setWelcomeChannel(GUILD_ID, channel.id);

  const welcome = require('../src/events/welcome.js');
  await welcome.execute(makeMember(guild));

  assert.strictEqual(sent.length, 1);
});

test('un salon d\'accueil injoignable ne fait pas planter le bot', async () => {
  const guild = fakeGuild({ id: GUILD_ID });
  guild.channels.fetch = async () => { throw new Error('Unknown Channel'); };
  db.setWelcomeChannel(GUILD_ID, 'c-supprime');

  const welcome = require('../src/events/welcome.js');
  await assert.doesNotReject(welcome.execute(makeMember(guild)));
});

test('sans salon d\'accueil configuré, rien n\'est envoyé', async () => {
  db.db.prepare('DELETE FROM guild_settings WHERE guild_id = ?').run(GUILD_ID);
  const guild = fakeGuild({ id: GUILD_ID });
  let fetched = false;
  guild.channels.fetch = async () => { fetched = true; return null; };

  const welcome = require('../src/events/welcome.js');
  await welcome.execute(makeMember(guild));

  assert.strictEqual(fetched, false);
});
