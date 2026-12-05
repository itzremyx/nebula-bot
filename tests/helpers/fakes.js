// Faux objets Discord (Collection, pas Map : `.find()` / `.last()` crashent
// avec une Map — cf. pièges connus du projet).
const { Collection } = require('discord.js');

function fakeUser(id, tag = `${id}#0001`) {
  return {
    id,
    tag,
    bot: false,
    username: tag.split('#')[0],
    // Indispensable : sans `toString`, les embeds contiennent l'objet au lieu
    // d'une mention.
    toString: () => `<@${id}>`,
    createdTimestamp: Date.now() - 86_400_000,
    displayAvatarURL: () => 'https://example.com/avatar.png'
  };
}

function fakeRole(id, { name = id, position = 1 } = {}) {
  return { id, name, position };
}

function fakeChannel(id = 'c-1', { name = 'general' } = {}) {
  return {
    id,
    name,
    isTextBased: () => true,
    messages: { fetch: async () => new Collection(), cache: new Collection() },
    send: async () => ({}),
    sendTyping: async () => {}
  };
}

function fakeGuild({ id = 'g-1', name = 'Serveur Test', botPosition = 99 } = {}) {
  const roles = new Collection();
  roles.set(id, fakeRole(id, { name: '@everyone', position: 0 }));

  const channel = fakeChannel();
  const channels = new Collection([[channel.id, channel]]);

  return {
    id,
    name,
    iconURL: () => 'https://example.com/icon.png',
    memberCount: 42,
    roles: { cache: roles, everyone: roles.get(id) },
    channels: { cache: channels, fetch: async () => channel },
    members: {
      me: {
        permissions: { has: () => true },
        roles: { highest: { position: botPosition } }
      }
    }
  };
}

function fakeInteraction({
  command,
  user,
  guild,
  channel,
  options = {},
  permissions = ['Administrator'],
  roles = []
} = {}) {
  const replies = [];
  const rolesCache = new Collection(roles.map(r => [r.id, r]));

  const interaction = {
    commandName: command,
    guildId: guild.id,
    guild,
    channel,
    user,
    member: {
      id: user.id,
      roles: { cache: rolesCache },
      permissions: { has: p => permissions.includes(p) }
    },
    memberPermissions: { has: p => permissions.includes(p) },
    replied: false,
    deferred: false,
    replies,
    isRepliable: () => true,
    options: {
      getUser: n => options[n] ?? null,
      getMember: n => options[n] ?? null,
      getString: n => options[n] ?? null,
      getBoolean: n => options[n] ?? null,
      getInteger: n => options[n] ?? null,
      getRole: n => options[n] ?? null,
      getChannel: n => options[n] ?? null,
      getSubcommand: () => options.subcommand ?? null,
      getSubcommandGroup: () => null
    },
    async reply(payload) { replies.push(payload); this.replied = true; return {}; },
    async editReply(payload) { replies.push(payload); return {}; },
    async followUp(payload) { replies.push(payload); return {}; },
    async deferReply() { this.deferred = true; return {}; },
    async update(payload) { replies.push(payload); return {}; }
  };

  return interaction;
}

module.exports = { fakeUser, fakeRole, fakeChannel, fakeGuild, fakeInteraction };
