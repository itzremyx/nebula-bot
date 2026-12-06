// Commandes de modération : ce sont les seules qui peuvent faire des dégâts
// irréversibles (bannir, expulser, effacer des messages), et elles n'avaient
// aucun test. On vérifie ici le contrôle de permission, le refus de modérer un
// administrateur, la trace en base et le compte rendu dans les journaux.
const test = require('node:test');
const assert = require('node:assert');
const { Collection } = require('discord.js');

const { bootstrapConfig } = require('./helpers/bootstrap');

const LOG_DIR = require('node:fs').mkdtempSync(
  require('node:path').join(require('node:os').tmpdir(), 'nebula-mod-logs-')
);
const config = bootstrapConfig({ logDir: LOG_DIR, modLogsChannelId: 'chan-logs' });

const database = require('../src/utils/database');
const { fakeGuild, fakeUser, fakeChannel, fakeRole, fakeInteraction } = require('./helpers/fakes');

const ban = require('../src/commands/moderation/ban');
const kick = require('../src/commands/moderation/kick');
const timeout = require('../src/commands/moderation/timeout');
const warn = require('../src/commands/moderation/warn');
const purge = require('../src/commands/moderation/purge');
const addrole = require('../src/commands/moderation/addrole');
const removerole = require('../src/commands/moderation/removerole');

const MODERATOR = fakeUser('m-1');
const TARGET = fakeUser('t-1');

/** Client Discord minimal : `sendLog()` passe par `client.channels.fetch`. */
function fakeClient() {
  const sent = [];
  return {
    sent,
    channels: {
      fetch: async id => ({
        id,
        isTextBased: () => true,
        send: async payload => {
          sent.push(payload);
          return payload;
        }
      })
    }
  };
}

/**
 * Serveur avec des membres réels dans le cache : c'est ce que lisent `kick`,
 * `timeout` et les commandes de rôle pour vérifier qui est visé.
 */
let guildCounter = 0;

function guildWith(members = [], { id = `g-mod-${++guildCounter}` } = {}) {
  const guild = fakeGuild({ id });
  guild.members.cache = new Collection(members.map(member => [member.id, member]));
  guild.members.ban = async () => {};
  guild.members.me = {
    permissions: { has: () => true },
    roles: { highest: { position: 99 } }
  };
  return guild;
}

/** Membre visé : `administrator` décide s'il est protégé. */
function fakeMember(user, { administrator = false, roles = [], failOn = null } = {}) {
  const member = {
    id: user.id,
    user,
    permissions: { has: p => administrator && p === 'Administrator' },
    roles: {
      cache: new Collection(roles.map(role => [role.id, role])),
      add: async (role, reason) => {
        if (failOn === 'add') throw new Error('hiérarchie');
        member.added = { role, reason };
      },
      remove: async (role, reason) => {
        if (failOn === 'remove') throw new Error('hiérarchie');
        member.removed = { role, reason };
      }
    },
    kick: async reason => {
      if (failOn === 'kick') throw new Error('permissions manquantes');
      member.kicked = reason;
    },
    timeout: async (ms, reason) => {
      member.timedOut = { ms, reason };
    }
  };
  return member;
}

function interactionFor(command, guild, { permissions = ['Administrator'], options = {} } = {}) {
  const interaction = fakeInteraction({
    command,
    user: MODERATOR,
    guild,
    channel: fakeChannel(),
    options,
    permissions
  });
  interaction.client = fakeClient();
  return interaction;
}

/** Titre du premier embed renvoyé, qui porte l'icône ✅ / ⚠️ / ❌. */
function firstTitle(interaction) {
  return interaction.replies[0]?.embeds?.[0]?.data?.title;
}

/** Valeur d'un champ de l'embed, dans la réponse la plus récente. */
function fieldValue(interaction, name) {
  const last = interaction.replies[interaction.replies.length - 1];
  const fields = last?.embeds?.[0]?.data?.fields ?? [];
  return fields.find(field => field.name === name)?.value;
}

function modActions(guildId, targetId) {
  return database.getModActionsFor(guildId, targetId, 20);
}

test('/ban refuse sans permission et ne bannit personne', async () => {
  const guild = guildWith();
  let banned = null;
  guild.members.ban = async (...args) => { banned = args; };

  const interaction = interactionFor('ban', guild, {
    permissions: [],
    options: { membre: TARGET, raison: 'test' }
  });
  await ban.execute(interaction);

  assert.match(firstTitle(interaction), /❌/);
  assert.equal(interaction.replies[0].ephemeral, true);
  assert.equal(banned, null, 'aucun bannissement ne doit partir');
  assert.equal(modActions(guild.id, TARGET.id).length, 0);
});

test('/ban bannit, journalise et enregistre l\'action', async () => {
  const guild = guildWith();
  let banned = null;
  guild.members.ban = async (target, options) => { banned = { target, options }; };

  const interaction = interactionFor('ban', guild, {
    permissions: ['BanMembers'],
    options: { membre: TARGET, raison: 'raid', jours: 3 }
  });
  await ban.execute(interaction);

  assert.equal(banned.target.id, TARGET.id);
  assert.deepEqual(banned.options, { days: 3, reason: 'raid' });

  assert.ok(firstTitle(interaction));
  assert.equal(fieldValue(interaction, 'Historique supprimé'), '3 jour(s)');
  assert.equal(fieldValue(interaction, 'Raison'), 'raid');

  const actions = modActions(guild.id, TARGET.id);
  assert.equal(actions.length, 1);
  assert.equal(actions[0].actionType, 'BAN');
  assert.equal(actions[0].moderatorId, MODERATOR.id);

  // Le journal de modération est parti dans le salon configuré.
  assert.equal(interaction.client.sent.length, 1);
});

test('/ban applique la raison par défaut et 0 jour sans option', async () => {
  const guild = guildWith();
  let banned = null;
  guild.members.ban = async (target, options) => { banned = options; };

  const interaction = interactionFor('ban', guild, {
    permissions: ['BanMembers'],
    options: { membre: TARGET }
  });
  await ban.execute(interaction);

  assert.deepEqual(banned, { days: 0, reason: 'Aucune raison fournie' });
});

test('/ban annonce un échec de l\'API sans enregistrer l\'action', async () => {
  const guild = guildWith();
  guild.members.ban = async () => { throw new Error('Permissions insuffisantes'); };

  const interaction = interactionFor('ban', guild, {
    permissions: ['BanMembers'],
    options: { membre: TARGET }
  });
  await ban.execute(interaction);

  assert.match(firstTitle(interaction), /❌/);
  assert.match(firstTitle(interaction), /Permissions insuffisantes/);
  assert.equal(modActions(guild.id, TARGET.id).length, 0);
});

test('/kick refuse un administrateur', async () => {
  const member = fakeMember(TARGET, { administrator: true });
  const guild = guildWith([member]);

  const interaction = interactionFor('kick', guild, {
    permissions: ['KickMembers'],
    options: { membre: TARGET }
  });
  await kick.execute(interaction);

  assert.match(firstTitle(interaction), /❌/);
  assert.match(firstTitle(interaction), /administrateur/);
  assert.equal(member.kicked, undefined);
});

test('/kick signale un membre absent du serveur', async () => {
  const guild = guildWith();

  const interaction = interactionFor('kick', guild, {
    permissions: ['KickMembers'],
    options: { membre: TARGET }
  });
  await kick.execute(interaction);

  assert.match(firstTitle(interaction), /n\'est pas sur le serveur|pas sur le serveur/);
  assert.equal(modActions(guild.id, TARGET.id).length, 0);
});

test('/kick expulse et enregistre l\'action', async () => {
  const member = fakeMember(TARGET);
  const guild = guildWith([member]);

  const interaction = interactionFor('kick', guild, {
    permissions: ['KickMembers'],
    options: { membre: TARGET, raison: 'spam' }
  });
  await kick.execute(interaction);

  assert.equal(member.kicked, 'spam');
  assert.equal(modActions(guild.id, TARGET.id)[0].actionType, 'KICK');
});

test('/timeout convertit la durée choisie et la nomme dans la réponse', async () => {
  const member = fakeMember(TARGET);
  const guild = guildWith([member]);

  const interaction = interactionFor('timeout', guild, {
    permissions: ['ModerateMembers'],
    options: { membre: TARGET, duree: String(3600000), raison: 'insultes' }
  });
  await timeout.execute(interaction);

  assert.deepEqual(member.timedOut, { ms: 3600000, reason: 'insultes' });
  assert.equal(fieldValue(interaction, 'Durée'), '1 heure');
  assert.equal(modActions(guild.id, TARGET.id)[0].actionType, 'TIMEOUT');
});

test('/timeout retombe sur les millisecondes pour une durée hors barème', async () => {
  const member = fakeMember(TARGET);
  const guild = guildWith([member]);

  const interaction = interactionFor('timeout', guild, {
    permissions: ['ModerateMembers'],
    options: { membre: TARGET, duree: '1234' }
  });
  await timeout.execute(interaction);

  assert.equal(member.timedOut.ms, 1234);
  assert.equal(fieldValue(interaction, 'Durée'), '1234 ms');
});

test('/timeout refuse d\'agir sur un administrateur', async () => {
  const member = fakeMember(TARGET, { administrator: true });
  const guild = guildWith([member]);

  const interaction = interactionFor('timeout', guild, {
    permissions: ['ModerateMembers'],
    options: { membre: TARGET, duree: String(600000) }
  });
  await timeout.execute(interaction);

  assert.match(firstTitle(interaction), /administrateur/);
  assert.equal(member.timedOut, undefined);
});

test('/warn enregistre l\'avertissement et annonce le total', async () => {
  const member = fakeMember(TARGET);
  const guild = guildWith([member, fakeMember(MODERATOR)]);

  const interaction = interactionFor('warn', guild, {
    permissions: ['ModerateMembers'],
    options: { membre: TARGET, raison: 'premier écart' }
  });
  interaction.channelId = 'chan-1';
  await warn.execute(interaction);

  const warns = database.getWarns(guild.id, TARGET.id);
  assert.equal(warns.length, 1);
  assert.equal(warns[0].reason, 'premier écart');
  assert.equal(warns[0].moderatorId, MODERATOR.id);
  assert.equal(fieldValue(interaction, 'Total d\'avertissements'), '1');

  // Une seconde fois, le total suit.
  await warn.execute(interaction);
  assert.equal(database.getWarns(guild.id, TARGET.id).length, 2);
  assert.equal(fieldValue(interaction, 'Total d\'avertissements'), '2');
});

test('/warn survit à un membre qui refuse les messages privés', async () => {
  // `target.send` lève quand le MP est fermé : le warn doit quand même passer.
  const member = fakeMember(TARGET);
  const guild = guildWith([member]);
  const target = Object.assign(fakeUser('t-dm'), {
    send: async () => { throw new Error('DM fermés'); }
  });

  const interaction = interactionFor('warn', guild, {
    permissions: ['ModerateMembers'],
    options: { membre: target, raison: 'test' }
  });
  await warn.execute(interaction);

  assert.equal(database.getWarns(guild.id, target.id).length, 1);
});

test('/purge filtre sur un membre et rapporte le bon nombre', async () => {
  const guild = guildWith();
  const messages = new Collection([
    ['1', { id: '1', author: { id: TARGET.id } }],
    ['2', { id: '2', author: { id: 'autre' } }],
    ['3', { id: '3', author: { id: TARGET.id } }],
    ['4', { id: '4', author: { id: TARGET.id } }]
  ]);
  let deleted = null;
  const channel = fakeChannel('chan-purge');
  channel.messages = { fetch: async () => messages };
  channel.bulkDelete = async (list, strict) => { deleted = { list, strict }; };

  const interaction = fakeInteraction({
    command: 'purge',
    user: MODERATOR,
    guild,
    channel,
    options: { nombre: 2, membre: TARGET },
    permissions: ['ManageMessages']
  });
  interaction.client = fakeClient();
  await purge.execute(interaction);

  assert.equal(deleted.list.length, 2);
  assert.ok(deleted.list.every(m => m.author.id === TARGET.id));
  assert.equal(fieldValue(interaction, 'Quantité'), '2');
  assert.equal(fieldValue(interaction, 'Filtre'), `<@${TARGET.id}>`);
});

test('/purge s\'arrête quand le filtre ne trouve rien', async () => {
  const guild = guildWith();
  const channel = fakeChannel('chan-vide');
  channel.messages = { fetch: async () => new Collection() };
  let bulk = false;
  channel.bulkDelete = async () => { bulk = true; };

  const interaction = fakeInteraction({
    command: 'purge',
    user: MODERATOR,
    guild,
    channel,
    options: { nombre: 10 },
    permissions: ['ManageMessages']
  });
  interaction.client = fakeClient();
  await purge.execute(interaction);

  assert.equal(bulk, false, 'aucune suppression ne doit partir');
  assert.match(firstTitle(interaction), /⚠️/);
  assert.equal(interaction.replies[0].ephemeral, true);
});

test('/purge refuse un salon non textuel', async () => {
  const guild = guildWith();
  const channel = fakeChannel('chan-vocal');
  channel.isTextBased = () => false;

  const interaction = fakeInteraction({
    command: 'purge',
    user: MODERATOR,
    guild,
    channel,
    options: { nombre: 5 },
    permissions: ['ManageMessages']
  });
  interaction.client = fakeClient();
  await purge.execute(interaction);

  assert.match(firstTitle(interaction), /❌/);
});

test('/addrole ajoute le rôle et l\'enregistre', async () => {
  const role = fakeRole('r-1', { name: 'Membre' });
  const member = fakeMember(TARGET);
  const guild = guildWith([member]);

  const interaction = interactionFor('addrole', guild, {
    permissions: ['ManageRoles'],
    options: { membre: TARGET, role }
  });
  await addrole.execute(interaction);

  assert.equal(member.added.role.id, 'r-1');
  assert.equal(modActions(guild.id, TARGET.id)[0].actionType, 'ADDROLE');
});

test('/addrole signale un rôle déjà détenu', async () => {
  const role = fakeRole('r-1', { name: 'Membre' });
  const member = fakeMember(TARGET, { roles: [role] });
  const guild = guildWith([member]);

  const interaction = interactionFor('addrole', guild, {
    permissions: ['ManageRoles'],
    options: { membre: TARGET, role }
  });
  await addrole.execute(interaction);

  assert.match(firstTitle(interaction), /⚠️/);
  assert.equal(member.added, undefined);
});

test('/addrole explique un échec de hiérarchie', async () => {
  const role = fakeRole('r-1', { name: 'Membre' });
  const member = fakeMember(TARGET, { failOn: 'add' });
  const guild = guildWith([member]);

  const interaction = interactionFor('addrole', guild, {
    permissions: ['ManageRoles'],
    options: { membre: TARGET, role }
  });
  await addrole.execute(interaction);

  assert.match(firstTitle(interaction), /hiérarchie/);
  assert.equal(modActions(guild.id, TARGET.id).length, 0);
});

test('/addrole refuse un membre absent du cache', async () => {
  const guild = guildWith();

  const interaction = interactionFor('addrole', guild, {
    permissions: ['ManageRoles'],
    options: { membre: TARGET, role: fakeRole('r-1') }
  });
  await addrole.execute(interaction);

  assert.match(firstTitle(interaction), /n\'est pas sur le serveur|pas sur le serveur/);
});

test('/removerole retire le rôle détenu', async () => {
  const role = fakeRole('r-1', { name: 'Membre' });
  const member = fakeMember(TARGET, { roles: [role] });
  const guild = guildWith([member]);

  const interaction = interactionFor('removerole', guild, {
    permissions: ['ManageRoles'],
    options: { membre: TARGET, role }
  });
  await removerole.execute(interaction);

  assert.equal(member.removed.role.id, 'r-1');
  assert.equal(modActions(guild.id, TARGET.id)[0].actionType, 'REMOVEROLE');
});

test('/removerole signale un rôle non détenu', async () => {
  const member = fakeMember(TARGET);
  const guild = guildWith([member]);

  const interaction = interactionFor('removerole', guild, {
    permissions: ['ManageRoles'],
    options: { membre: TARGET, role: fakeRole('r-1') }
  });
  await removerole.execute(interaction);

  assert.match(firstTitle(interaction), /⚠️/);
  assert.equal(member.removed, undefined);
});

test('chaque commande de modération déclare sa permission par défaut', () => {
  const expected = {
    ban: 'BanMembers',
    kick: 'KickMembers',
    timeout: 'ModerateMembers',
    warn: 'ModerateMembers',
    purge: 'ManageMessages',
    addrole: 'ManageRoles',
    removerole: 'ManageRoles'
  };

  for (const [name, permission] of Object.entries(expected)) {
    const command = { ban, kick, timeout, warn, purge, addrole, removerole }[name];
    // `setDefaultMemberPermissions` stocke un BigInt : on relit la valeur brute.
    const declared = command.data.toJSON().default_member_permissions;
    assert.equal(BigInt(declared), require('discord.js').PermissionFlagsBits[permission], name);
  }
});
