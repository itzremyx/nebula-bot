// /rank : affichage du niveau, de la barre de progression et de l'XP restant.
const test = require('node:test');
const assert = require('node:assert');

const { bootstrapConfig } = require('./helpers/bootstrap');
bootstrapConfig();

const db = require('../src/utils/database');
const { fakeGuild, fakeUser, fakeInteraction } = require('./helpers/fakes');
const { xpForLevel } = require('../src/utils/levels');

const GUILD_ID = 'g-rank';
const AUTHOR = 'u-rank-author';
const OTHER = 'u-rank-other';

const rank = require('../src/commands/general/rank');

function makeInteraction(options = {}) {
  const guild = fakeGuild({ id: GUILD_ID });
  return fakeInteraction({
    command: 'rank',
    user: fakeUser(AUTHOR, 'auteur#0001'),
    guild,
    channel: guild.channels.cache.first(),
    options
  });
}

/** Description de l'embed renvoyé par la commande. */
function descriptionOf(interaction) {
  return interaction.replies[0].embeds[0].data.description;
}

function fieldOf(interaction, name) {
  return interaction.replies[0].embeds[0].data.fields.find(field => field.name === name);
}

test.beforeEach(() => {
  db.db.prepare('DELETE FROM xp WHERE guild_id = ?').run(GUILD_ID);
});
test.after(() => {
  db.db.prepare('DELETE FROM xp WHERE guild_id = ?').run(GUILD_ID);
});

test('/rank décrit un membre sans XP au niveau 1', async () => {
  const interaction = makeInteraction();
  await rank.execute(interaction);

  assert.strictEqual(interaction.replies.length, 1);
  assert.strictEqual(fieldOf(interaction, 'Niveau').value, '`1`');

  // Le titre de palier le plus bas s'applique dès le niveau 1.
  assert.match(descriptionOf(interaction), /Poussière d'étoile/);
});

test('/rank affiche la barre de progression et l\'XP restant', async () => {
  // 2025 XP = palier du niveau 10 : la barre doit être vide, sans reste.
  db.setXP(AUTHOR, GUILD_ID, xpForLevel(10));
  const interaction = makeInteraction();
  await rank.execute(interaction);

  const description = descriptionOf(interaction);
  assert.strictEqual(fieldOf(interaction, 'Niveau').value, '`10`');
  assert.match(description, /`▱{14}`/);
  assert.match(description, /\*\*0%\*\*/);
  assert.strictEqual(fieldOf(interaction, 'Restant').value, `\`${xpForLevel(11) - xpForLevel(10)}\` XP`);
});

test('/rank remplit la barre à mi-parcours', async () => {
  const start = xpForLevel(10);
  const half = Math.floor((xpForLevel(11) - start) / 2);
  db.setXP(AUTHOR, GUILD_ID, start + half);

  const interaction = makeInteraction();
  await rank.execute(interaction);

  // 7 blocs sur 14 : la proportion se lit dans la chaîne.
  assert.match(descriptionOf(interaction), /`▰{7}▱{7}`/);
});

test('/rank vise le membre passé en option', async () => {
  db.setXP(OTHER, GUILD_ID, 1234);

  const interaction = makeInteraction({ membre: fakeUser(OTHER, 'autre#0001') });
  await rank.execute(interaction);

  const embed = interaction.replies[0].embeds[0].data;
  assert.strictEqual(embed.title, 'autre');
  assert.strictEqual(fieldOf(interaction, 'XP').value.startsWith('`1 234`'), true);
});

test('/rank traite le niveau maximum sans division par zéro', async () => {
  db.setXP(AUTHOR, GUILD_ID, 1000000);
  const interaction = makeInteraction();
  await rank.execute(interaction);

  assert.strictEqual(fieldOf(interaction, 'Restant').value, '`Niveau maximum`');
});
