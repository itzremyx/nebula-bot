const test = require('node:test');
const assert = require('node:assert');
const { Collection, ChannelType, PermissionFlagsBits } = require('discord.js');

const { bootstrapConfig } = require('./helpers/bootstrap');
bootstrapConfig();

const db = require('../src/utils/database');
const { fakeUser } = require('./helpers/fakes');
const { createTicketChannel } = require('../src/utils/ticket');

let counter = 0;

function makeGuild({ channels = [], categoryPresent = false } = {}) {
  const id = `g-ticket-${++counter}`;
  const cache = new Collection();
  for (const channel of channels) cache.set(channel.id, channel);
  if (categoryPresent) {
    cache.set('cat-existing', { id: 'cat-existing', type: ChannelType.GuildCategory, name: 'Tickets' });
  }

  const created = [];
  const sends = [];

  const guild = {
    id,
    iconURL: () => 'https://example.com/icon.png',
    roles: { everyone: 'everyone-role' },
    members: { me: { id: 'bot-1' } },
    channels: {
      cache,
      find: fn => cache.find(fn),
      create: async opts => {
        created.push(opts);
        if (opts.type === ChannelType.GuildCategory) {
          const category = { id: 'cat-created', type: ChannelType.GuildCategory, name: opts.name };
          cache.set(category.id, category);
          return category;
        }
        const ticket = {
          id: `ticket-${counter}`,
          type: ChannelType.GuildText,
          send: async payload => { sends.push(payload); return payload; }
        };
        cache.set(ticket.id, ticket);
        return ticket;
      }
    }
  };

  return { guild, created, sends };
}

function interactionStub() {
  const replies = [];
  return {
    replies,
    async reply(payload) { replies.push(payload); return {}; }
  };
}

test('une catégorie inconnue ne crée aucun ticket', async () => {
  const { guild, created } = makeGuild();
  const result = await createTicketChannel(guild, fakeUser('u-1'), 'inconnue', null);

  assert.equal(result, null);
  assert.equal(created.length, 0);
});

test('un ticket déjà ouvert dans un salon vivant bloque la création', async () => {
  const live = { id: 'chan-live', type: ChannelType.GuildText };
  const { guild, created } = makeGuild({ channels: [live] });
  const user = fakeUser('u-2');
  db.createTicket('chan-live', guild.id, user.id, 'stuff');

  const interaction = interactionStub();
  const result = await createTicketChannel(guild, user, 'stuff', interaction);

  assert.equal(result, null);
  assert.equal(created.length, 0);
  assert.equal(interaction.replies.length, 1);
  assert.match(interaction.replies[0].embeds[0].data.title, /⚠️/);
  assert.equal(interaction.replies[0].ephemeral, true);
});

test('un ticket orphelin est fermé puis un nouveau est ouvert', async () => {
  const { guild, created, sends } = makeGuild();
  const user = fakeUser('u-3');
  db.createTicket('chan-gone', guild.id, user.id, 'stuff');
  assert.equal(db.getOpenTickets(guild.id, user.id).length, 1);

  const interaction = interactionStub();
  const channel = await createTicketChannel(guild, user, 'stuff', interaction);

  assert.ok(channel);
  assert.equal(db.getTicket('chan-gone').status, 'closed');
  assert.equal(created.filter(c => c.type === ChannelType.GuildText).length, 1);
  assert.equal(db.getOpenTickets(guild.id, user.id).length, 1);
  assert.match(sends[0].content, new RegExp(`<@${user.id}>`));
  assert.equal(interaction.replies[0].embeds[0].data.title.includes('✅'), true);
});

test('le salon de ticket porte les permissions de l’auteur', async () => {
  const { guild, created } = makeGuild();
  const user = fakeUser('u-4');

  const channel = await createTicketChannel(guild, user, 'joueurs', null);

  const text = created.find(c => c.type === ChannelType.GuildText);
  assert.ok(text);
  assert.equal(text.name, 'ticket-u-4');
  assert.equal(text.parent, 'cat-created');

  const allowed = text.permissionOverwrites.find(o => o.id === user.id);
  assert.ok(allowed, 'l’auteur doit voir son salon');
  assert.ok(allowed.allow.includes(PermissionFlagsBits.ViewChannel));

  const record = db.getOpenTickets(guild.id, user.id);
  assert.equal(record.length, 1);
  assert.equal(record[0].category, 'Joueurs');
  assert.ok(channel);
});

test('une catégorie Tickets existante est réutilisée', async () => {
  const { guild, created } = makeGuild({ categoryPresent: true });
  const user = fakeUser('u-5');

  await createTicketChannel(guild, user, 'autre', null);

  assert.equal(created.filter(c => c.type === ChannelType.GuildCategory).length, 0);
  const text = created.find(c => c.type === ChannelType.GuildText);
  assert.equal(text.parent, 'cat-existing');
});
