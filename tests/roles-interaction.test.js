const test = require('node:test');
const assert = require('node:assert');
const { Collection } = require('discord.js');

const { bootstrapConfig } = require('./helpers/bootstrap');
bootstrapConfig();

const db = require('../src/utils/database');
const { fakeGuild, fakeRole } = require('./helpers/fakes');
const {
  buildRolesEmbed,
  buildRolesComponents,
  publishRolesPanel,
  handleRolesInteraction
} = require('../src/utils/roles');

let counter = 0;
function guildWith(roles = [], { botPosition = 99 } = {}) {
  const guild = fakeGuild({ id: `g-roles-${++counter}`, botPosition });
  guild.members.me.id = 'bot-1';
  for (const role of roles) guild.roles.cache.set(role.id, role);
  return guild;
}

function memberOf(guild, heldIds = []) {
  const cache = new Collection(heldIds.map(id => [id, guild.roles.cache.get(id) ?? { id }]));
  return {
    roles: {
      cache,
      add: async role => { cache.set(role.id, role); },
      remove: async role => { cache.delete(role.id); }
    }
  };
}

function replyInteraction(guild, member, { customId, values, select = false } = {}) {
  return {
    guildId: guild.id,
    guild,
    member,
    customId,
    values,
    isStringSelectMenu: () => select,
    replies: [],
    async reply(payload) { this.replies.push(payload); return {}; }
  };
}

function title(interaction) {
  return interaction.replies[0]?.embeds?.[0]?.data?.title;
}

test('buildRolesEmbed liste les rôles et prévoit le cas vide', () => {
  const guild = fakeGuild({ id: 'g-embed' });
  const full = buildRolesEmbed(guild, [
    { name: 'Membre', members: { size: 3 } },
    { name: 'Bleu', members: { size: 1 } }
  ]);
  const fields = full.data.fields;
  assert.equal(fields.length, 2);
  assert.equal(fields[0].name, 'Membre');
  assert.match(fields[0].value, /3/);

  const empty = buildRolesEmbed(guild, []);
  assert.equal(empty.data.fields[0].name, 'Aucun rôle');
});

test('buildRolesComponents produit des boutons puis un menu au-delà de 25', () => {
  const small = buildRolesComponents([fakeRole('r-1', { name: 'Membre' })]);
  assert.equal(small.length, 1);
  assert.equal(small[0].components[0].data.custom_id, 'roles_toggle:r-1');

  const many = Array.from({ length: 26 }, (_, i) => fakeRole(`r-${i}`, { name: `Rôle ${i}` }));
  const big = buildRolesComponents(many);
  assert.equal(big.length, 1);
  assert.equal(big[0].components[0].data.custom_id, 'roles_toggle_select');
});

test('sans auto-rôle configuré, le menu répond qu’il est inactif', async () => {
  const guild = guildWith();
  const interaction = replyInteraction(guild, memberOf(guild), { customId: 'roles_toggle:r-1' });

  await handleRolesInteraction(interaction);

  assert.match(title(interaction), /❌/);
  assert.equal(interaction.replies[0].ephemeral, true);
});

test('un bouton ajoute puis retire un rôle autorisé', async () => {
  const guild = guildWith([fakeRole('r-1', { name: 'Membre', position: 5 })]);
  db.toggleAutoRole(guild.id, 'r-1');
  const member = memberOf(guild);

  const add = replyInteraction(guild, member, { customId: 'roles_toggle:r-1' });
  await handleRolesInteraction(add);
  assert.ok(member.roles.cache.has('r-1'));
  assert.match(add.replies[0].embeds[0].data.description, /Ajouté/);

  const remove = replyInteraction(guild, member, { customId: 'roles_toggle:r-1' });
  await handleRolesInteraction(remove);
  assert.ok(!member.roles.cache.has('r-1'));
  assert.match(remove.replies[0].embeds[0].data.description, /Retiré/);
});

test('un rôle non autorisé est refusé', async () => {
  const guild = guildWith([fakeRole('r-x', { name: 'Secret' })]);
  db.toggleAutoRole(guild.id, 'r-1');
  guild.roles.cache.set('r-1', fakeRole('r-1', { name: 'Membre', position: 5 }));

  const interaction = replyInteraction(guild, memberOf(guild), { customId: 'roles_toggle:r-x' });
  await handleRolesInteraction(interaction);

  assert.match(title(interaction), /auto-attribuable/);
});

test('un rôle supprimé du serveur est signalé', async () => {
  const guild = guildWith();
  db.toggleAutoRole(guild.id, 'r-gone');

  const interaction = replyInteraction(guild, memberOf(guild), { customId: 'roles_toggle:r-gone' });
  await handleRolesInteraction(interaction);

  assert.match(title(interaction), /n'existe plus/);
});

test('un rôle au-dessus du bot est refusé', async () => {
  const guild = guildWith([fakeRole('r-high', { name: 'Admin', position: 50 })], { botPosition: 10 });
  db.toggleAutoRole(guild.id, 'r-high');

  const interaction = replyInteraction(guild, memberOf(guild), { customId: 'roles_toggle:r-high' });
  await handleRolesInteraction(interaction);

  assert.match(title(interaction), /hiérarchie/);
});

test('un échec d’ajout est annoncé', async () => {
  const guild = guildWith([fakeRole('r-1', { name: 'Membre', position: 5 })]);
  db.toggleAutoRole(guild.id, 'r-1');
  const member = memberOf(guild);
  member.roles.add = async () => { throw new Error('permissions'); };

  const interaction = replyInteraction(guild, member, { customId: 'roles_toggle:r-1' });
  await handleRolesInteraction(interaction);

  assert.match(title(interaction), /Impossible de modifier/);
});

test('le menu déroulant ajoute et retire selon la sélection', async () => {
  const guild = guildWith([
    fakeRole('r-keep', { name: 'Garder', position: 5 }),
    fakeRole('r-drop', { name: 'Retirer', position: 6 })
  ]);
  db.toggleAutoRole(guild.id, 'r-keep');
  db.toggleAutoRole(guild.id, 'r-drop');

  const member = memberOf(guild, ['r-drop']);
  const interaction = replyInteraction(guild, member, {
    customId: 'roles_toggle_select',
    values: ['r-keep'],
    select: true
  });

  await handleRolesInteraction(interaction);

  assert.ok(member.roles.cache.has('r-keep'));
  assert.ok(!member.roles.cache.has('r-drop'));
  const description = interaction.replies[0].embeds[0].data.description;
  assert.match(description, /Ajouté/);
  assert.match(description, /Retiré/);
});

test('publishRolesPanel crée puis réédite le message', async () => {
  const guild = guildWith([fakeRole('r-1', { name: 'Membre', position: 5 })]);
  const roles = [{ ...guild.roles.cache.get('r-1'), members: { size: 2 } }];

  let sent = 0;
  let edited = null;
  const channel = {
    messages: {
      fetch: async id => ({ id, edit: async payload => { edited = payload; } })
    },
    send: async () => { sent += 1; return { id: 'm-new' }; }
  };

  const first = await publishRolesPanel(channel, guild, roles);
  assert.equal(first, 'm-new');
  assert.equal(sent, 1);
  assert.equal(db.getGuildFeature(guild.id, 'roles_panel_message_id'), 'm-new');

  const second = await publishRolesPanel(channel, guild, roles);
  assert.equal(second, 'm-new');
  assert.equal(sent, 1);
  assert.ok(edited);
});
