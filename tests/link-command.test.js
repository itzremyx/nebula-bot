// Exécution réelle de /link : plus de faux conflit ni d'auto-mention quand
// la seule liaison existante est une demande en attente du même membre.
const test = require('node:test');
const assert = require('node:assert');

const { bootstrapConfig } = require('./helpers/bootstrap');
const config = bootstrapConfig();
config.requireLinkApproval = true;

const db = require('../src/utils/database');
const { fakeGuild, fakeChannel, fakeUser, fakeInteraction } = require('./helpers/fakes');
const linkCommand = require('../src/commands/general/link');

const GUILD_ID = 'g-link-cmd';
const MINECRAFT_UUID = 'b50ad385-829d-3141-a216-7e7d7539ba7f';

function reset() {
  for (const table of ['links', 'guild_settings', 'guild_features']) {
    db.db.prepare(`DELETE FROM ${table} WHERE guild_id = ?`).run(GUILD_ID);
  }
}

async function runLink(user, pseudo) {
  const guild = fakeGuild({ id: GUILD_ID });
  const interaction = fakeInteraction({
    command: 'link',
    user,
    guild,
    channel: fakeChannel(),
    options: { pseudo }
  });
  await linkCommand.execute(interaction);
  return interaction;
}

function allText(interaction) {
  return JSON.stringify(interaction.replies);
}

test.beforeEach(reset);
test.after(reset);

test('/link enregistre une liaison simple', async () => {
  const interaction = await runLink(fakeUser('u-solo'), 'Notch');

  const link = db.getLink(GUILD_ID, 'u-solo');
  assert.ok(link, 'liaison non créée');
  assert.strictEqual(link.mcName, 'Notch');
  assert.match(allText(interaction), /Pseudo enregistré/i);
});

test('l\'UUID est celui du serveur cracké (hors-ligne)', async () => {
  const interaction = await runLink(fakeUser('u-uuid'), 'Notch');
  const link = db.getLink(GUILD_ID, 'u-uuid');

  assert.strictEqual(link.mcUuid, MINECRAFT_UUID);
  assert.match(allText(interaction), /hors-ligne/i);
});

test('re-demander le même pseudo est bloqué proprement, sans auto-mention', async () => {
  const user = fakeUser('u-self');

  // Cas qui posait problème : une seule demande `pending` sur ce pseudo,
  // appartenant au membre lui-même.
  db.linkAccount(GUILD_ID, 'u-self', 'Notch', MINECRAFT_UUID, { verified: false, status: 'pending' });

  const interaction = await runLink(user, 'Notch');
  const text = allText(interaction);

  assert.ok(!/@u-self/.test(text), `auto-mention : ${text}`);
  assert.ok(!/déjà réclamé/i.test(text), `faux conflit : ${text}`);
  assert.match(text, /déjà relié/i, text);
  assert.match(text, /en attente de validation par le staff/i, text);

  // Aucune seconde demande créée
  assert.strictEqual(db.getPendingLinks(GUILD_ID).length, 1, `demandes : ${db.getPendingLinks(GUILD_ID).length}`);
});

test('une demande d\'un autre membre en attente ne bloque pas', async () => {
  db.linkAccount(GUILD_ID, 'u-prems', 'Herobrine', 'uuid-1', { verified: false, status: 'pending' });

  const interaction = await runLink(fakeUser('u-second'), 'Herobrine');
  const text = allText(interaction);

  assert.ok(!text.includes('<@u-prems>'), `mention d'un tiers : ${text}`);
  assert.ok(!/déjà réclamé/i.test(text), `faux conflit : ${text}`);
});

test('un vrai conflit (liaison validée) passe en attente et notifie le staff', async () => {
  db.linkAccount(GUILD_ID, 'u-owner', 'Notch', MINECRAFT_UUID, { verified: true, status: 'verified' });

  const interaction = await runLink(fakeUser('u-intrus'), 'Notch');
  const text = allText(interaction);

  assert.match(text, /déjà réclamé/i, text);
  assert.ok(text.includes('<@u-owner>'), `le vrai propriétaire doit être mentionné : ${text}`);

  const created = db.getLink(GUILD_ID, 'u-intrus');
  assert.ok(created, 'demande non enregistrée');
  assert.strictEqual(created.status, 'pending');
});

test('un conflit ne crée pas deux demandes si on réessaie', async () => {
  db.linkAccount(GUILD_ID, 'u-owner', 'Notch', MINECRAFT_UUID, { verified: true, status: 'verified' });
  await runLink(fakeUser('u-intrus'), 'Notch');

  const before = db.getPendingLinks(GUILD_ID).length;
  const interaction = await runLink(fakeUser('u-intrus'), 'Notch');

  assert.strictEqual(db.getPendingLinks(GUILD_ID).length, before, 'demande dupliquée');
  assert.match(allText(interaction), /déjà relié/i);
});

test('le pseudo est débarrassé des espaces superflus', async () => {
  await runLink(fakeUser('u-case'), '  Notch  ');
  const link = db.getLink(GUILD_ID, 'u-case');

  assert.strictEqual(link.mcName, 'Notch', `obtenu : ${JSON.stringify(link.mcName)}`);
});

test('un pseudo invalide est refusé', async () => {
  const interaction = await runLink(fakeUser('u-bad'), 'ab');
  assert.match(allText(interaction), /pseudo|invalide/i);
  assert.strictEqual(db.getLink(GUILD_ID, 'u-bad'), null);
});
