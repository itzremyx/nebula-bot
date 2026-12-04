// Chaîne complète d'un clic de vote : handler → base → réédition du message.
const test = require('node:test');
const assert = require('node:assert');
const { Collection } = require('discord.js');

const { bootstrapConfig } = require('./helpers/bootstrap');
bootstrapConfig();

const { setSuggestionVote, getSuggestionVotes } = require('../src/utils/database');
const interactionCreate = require('../src/events/interactionCreate');

/** Message fake minimal, avec des composants relus comme ceux de discord.js. */
function fakeMessage(id, rows) {
  const msg = {
    id,
    components: rows,
    edited: null,
    embeds: [],
    async edit(payload) {
      msg.edited = payload;
      if (payload.components) msg.components = payload.components;
      return msg;
    }
  };
  return msg;
}

function fakeClick(customId, message, userId = 'u-clicker') {
  const replies = [];
  const interaction = {
    customId,
    user: { id: userId, tag: `${userId}#0001`, bot: false },
    member: { id: userId, permissions: { has: () => false } },
    memberPermissions: { has: () => false },
    guildId: 'g-flow',
    guild: { id: 'g-flow' },
    channel: { id: 'chan', messages: { cache: new Collection([[message.id, message]]), fetch: async id => {
      if (id !== message.id) throw new Error('inconnu');
      return message;
    } } },
    isButton: () => true,
    isChatInputCommand: () => false,
    isStringSelectMenu: () => false,
    isRoleSelectMenu: () => false,
    isChannelSelectMenu: () => false,
    isUserSelectMenu: () => false,
    isModalSubmit: () => false,
    deferred: false,
    replied: false,
    async reply(payload) {
      replies.push(payload);
      interaction.replied = true;
      return payload;
    },
    async update() {},
    async deferReply() { interaction.deferred = true; },
    async editReply(payload) { replies.push(payload); return payload; },
    async followUp(payload) { replies.push(payload); return payload; }
  };
  return { interaction, replies };
}

test('un clic sur Pour enregistre le vote et réédite le message', async () => {
  const messageId = '100000000000000001';
  const staffRow = { components: [{ data: { custom_id: `suggest_approve_${messageId}` } }] };
  const message = fakeMessage(messageId, [staffRow]);

  const { interaction, replies } = fakeClick(`suggest_vote_up_${messageId}`, message);
  await interactionCreate.execute(interaction);

  assert.deepStrictEqual(getSuggestionVotes(messageId, 'u-clicker'), { up: 1, down: 0, mine: 'up' });
  assert.strictEqual(message.edited.components.length, 2, 'boutons staff + votes');
  assert.strictEqual(message.edited.components[0], staffRow, 'la rangée staff est préservée');
  assert.strictEqual(message.edited.components[1].components[0].data.label, 'Pour · 1');
  assert.ok(replies[0].ephemeral, 'la confirmation est éphémère');
  assert.ok(replies[0].embeds[0].data.title.includes('Vote enregistré'));
});

test('un second clic retire le vote et met le message à jour', async () => {
  const messageId = '100000000000000001';
  const message = fakeMessage(messageId, []);
  const { interaction } = fakeClick(`suggest_vote_up_${messageId}`, message, 'u-clicker');
  await interactionCreate.execute(interaction);

  assert.deepStrictEqual(getSuggestionVotes(messageId, 'u-clicker'), { up: 0, down: 0, mine: null });
  assert.strictEqual(message.edited.components[0].components[0].data.label, 'Pour · 0');
});

test('un customId de vote malformé ne fait rien', async () => {
  const message = fakeMessage('x', []);
  const { interaction, replies } = fakeClick('suggest_vote_up_abc', message);
  await interactionCreate.execute(interaction);
  assert.strictEqual(replies.length, 0);
});

test('un message supprimé n\'empêche pas de voter', async () => {
  const message = fakeMessage('100000000000000002', []);
  const { interaction, replies } = fakeClick('suggest_vote_down_100000000000000002', message, 'u-late');
  interaction.channel.messages.fetch = async () => { throw new Error('Unknown Message'); };
  await interactionCreate.execute(interaction);

  assert.deepStrictEqual(getSuggestionVotes('100000000000000002', 'u-late'), { up: 0, down: 1, mine: 'down' });
  assert.ok(replies[0].embeds[0].data.description.includes('contre'));
});

test('le handler staff exige toujours ManageMessages', async () => {
  setSuggestionVote('100000000000000003', 'u-a', 'up');
  const message = fakeMessage('100000000000000003', []);
  const { interaction, replies } = fakeClick('suggest_approve_100000000000000003', message);
  await interactionCreate.execute(interaction);

  assert.ok(replies[0].embeds[0].data.title.includes('gérer les messages'));
  assert.strictEqual(message.edited, null, 'le message ne doit pas être modifié');
});
