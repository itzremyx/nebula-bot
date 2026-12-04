// /leaderboard : classement du serveur, position personnelle et cas vide.
const test = require('node:test');
const assert = require('node:assert');
const { Collection } = require('discord.js');

const { bootstrapConfig } = require('./helpers/bootstrap');
bootstrapConfig();

const db = require('../src/utils/database');
const { fakeGuild, fakeUser, fakeInteraction } = require('./helpers/fakes');

const GUILD_ID = 'g-leaderboard';

const leaderboard = require('../src/commands/general/leaderboard');

/**
 * Serveur dont le cache de membres contient les pseudos attendus.
 * `members.cache` reste une Collection : `.get()` est ce que lit la commande.
 */
function guildWithUsers(users) {
  const guild = fakeGuild({ id: GUILD_ID, name: 'Serveur Classement' });
  guild.members.cache = new Collection(users.map(user => [user.id, { id: user.id, user }]));
  return guild;
}

function makeInteraction({ user = fakeUser('u-me', 'moi#0001'), users = [], options = {} } = {}) {
  const guild = guildWithUsers(users);
  return fakeInteraction({
    command: 'leaderboard',
    user,
    guild,
    channel: guild.channels.cache.first(),
    options
  });
}

function descriptionOf(interaction) {
  return interaction.replies[0].embeds[0].data.description;
}

test.beforeEach(() => {
  db.db.prepare('DELETE FROM xp WHERE guild_id = ?').run(GUILD_ID);
});
test.after(() => {
  db.db.prepare('DELETE FROM xp WHERE guild_id = ?').run(GUILD_ID);
});

test('/leaderboard prévient quand personne n\'a d\'XP', async () => {
  const interaction = makeInteraction();
  await leaderboard.execute(interaction);

  const reply = interaction.replies[0];
  assert.strictEqual(reply.ephemeral, true);
  assert.match(reply.embeds[0].data.description, /Personne n'a encore gagné d'XP/);
});

test('/leaderboard liste les membres du plus actif au moins actif', async () => {
  const alice = fakeUser('u-alice', 'alice#0001');
  const bob = fakeUser('u-bob', 'bob#0001');
  db.setXP(alice.id, GUILD_ID, 5000);
  db.setXP(bob.id, GUILD_ID, 300);

  const interaction = makeInteraction({ users: [alice, bob] });
  await leaderboard.execute(interaction);

  const lines = descriptionOf(interaction).split('\n');
  const aliceLine = lines.findIndex(line => line.includes('alice'));
  const bobLine = lines.findIndex(line => line.includes('bob'));

  assert.ok(aliceLine > -1 && bobLine > -1, 'les deux membres doivent figurer');
  assert.ok(aliceLine < bobLine, 'alice doit passer avant bob');
  assert.match(lines[aliceLine], /`01` alice/);
});

test('/leaderboard marque l\'auteur de la commande', async () => {
  const me = fakeUser('u-me', 'moi#0001');
  db.setXP(me.id, GUILD_ID, 900);

  const interaction = makeInteraction({ user: me, users: [me] });
  await leaderboard.execute(interaction);

  assert.match(descriptionOf(interaction), /moi · toi/);
});

test('/leaderboard affiche la position d\'un membre hors du top', async () => {
  const first = fakeUser('u-first', 'premier#0001');
  const me = fakeUser('u-me', 'moi#0001');
  db.setXP(first.id, GUILD_ID, 9000);
  db.setXP(me.id, GUILD_ID, 50);

  const interaction = makeInteraction({
    user: me,
    users: [first, me],
    options: { limite: 1 }
  });
  await leaderboard.execute(interaction);

  const description = descriptionOf(interaction);
  assert.ok(!description.includes('premier') || !description.includes('moi · toi'), 'le top ne contient qu\'un membre');
  assert.match(description, /Ta position : `#2`/);
});

test('/leaderboard respecte l\'option limite', async () => {
  for (let i = 0; i < 5; i++) {
    db.setXP(`u-bulk-${i}`, GUILD_ID, 100 + i);
  }

  const interaction = makeInteraction({ options: { limite: 2 } });
  await leaderboard.execute(interaction);

  const description = descriptionOf(interaction);
  assert.match(description, /\*\*2\*\* membres/);
  assert.strictEqual((description.match(/niveau `\d+`/g) || []).length, 2);
});

test('/leaderboard nomme un membre absent du cache', async () => {
  // Aucun membre fourni : la commande ne doit pas lever, juste afficher un
  // libellé de repli.
  db.setXP('u-ghost', GUILD_ID, 700);

  const interaction = makeInteraction();
  await leaderboard.execute(interaction);

  assert.match(descriptionOf(interaction), /Utilisateur inconnu/);
});
