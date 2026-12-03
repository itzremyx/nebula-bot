// /link-approve et /link-reject : résultat de l'écriture vérifié, réponse
// unique (defer + editReply), et journalisation de la décision staff.
const test = require('node:test');
const assert = require('node:assert');
const { PermissionFlagsBits } = require('discord.js');

const { bootstrapConfig } = require('./helpers/bootstrap');
const config = bootstrapConfig();

const db = require('../src/utils/database');
const { fakeGuild, fakeChannel, fakeUser, fakeInteraction } = require('./helpers/fakes');
const approveCommand = require('../src/commands/moderation/link-approve');
const rejectCommand = require('../src/commands/moderation/link-reject');

const GUILD_ID = 'g-mod-link';

function reset() {
  for (const table of ['links', 'mod_actions', 'guild_settings', 'guild_features']) {
    try {
      db.db.prepare(`DELETE FROM ${table} WHERE guild_id = ?`).run(GUILD_ID);
    } catch {
      // Table absente du schéma : rien à nettoyer.
    }
  }
}

test.beforeEach(reset);
test.after(reset);

/**
 * Construit une interaction staff avec un client minimal (les MP et le salon
 * de logs ne doivent jamais faire échouer la commande).
 */
function staffInteraction(command, options) {
  const guild = fakeGuild({ id: GUILD_ID });
  const interaction = fakeInteraction({
    command,
    user: fakeUser('u-staff', 'staff#0001'),
    guild,
    channel: fakeChannel(),
    options,
    // Les commandes passent des BigInt (PermissionFlagsBits), pas des chaînes.
    permissions: [PermissionFlagsBits.ManageGuild]
  });

  interaction.client = {
    channels: { fetch: async () => fakeChannel() },
    users: { fetch: async id => fakeUser(id) }
  };

  return interaction;
}

function allText(interaction) {
  return JSON.stringify(interaction.replies);
}

test('/link-approve valide la demande et passe la liaison en verified', async () => {
  const member = fakeUser('u-member');
  db.linkAccount(GUILD_ID, member.id, 'Notch', 'uuid-1', { verified: false, status: 'pending' });

  const interaction = staffInteraction('link-approve', { membre: member });
  await approveCommand.execute(interaction);

  assert.strictEqual(db.getLink(GUILD_ID, member.id).status, 'verified');
  assert.strictEqual(interaction.deferred, true, 'la commande doit accuser réception');
  assert.strictEqual(interaction.replies.length, 1, 'une seule réponse attendue (editReply)');
  assert.match(allText(interaction), /validée/i);
});

test('/link-approve refuse de traiter une demande qui n\'est pas en attente', async () => {
  const member = fakeUser('u-member');
  db.linkAccount(GUILD_ID, member.id, 'Notch', 'uuid-1', { verified: false, status: 'linked' });

  const interaction = staffInteraction('link-approve', { membre: member });
  await approveCommand.execute(interaction);

  assert.match(allText(interaction), /pas en attente/i);
  assert.strictEqual(db.getLink(GUILD_ID, member.id).status, 'linked', 'statut modifié à tort');
});

test('/link-approve signale une demande déjà traitée entre-temps', async () => {
  const member = fakeUser('u-member');
  db.linkAccount(GUILD_ID, member.id, 'Notch', 'uuid-1', { verified: false, status: 'pending' });

  const interaction = staffInteraction('link-approve', { membre: member });
  // `deferReply` est le seul point d'attente entre la lecture du statut et
  // l'écriture : c'est là qu'un autre staff peut trancher.
  interaction.deferReply = async () => {
    interaction.deferred = true;
    db.approveLink(GUILD_ID, member.id);
  };

  await approveCommand.execute(interaction);
  assert.match(allText(interaction), /déjà traitée/i);
});

test('/link-approve rétrograde l\'ancien détenteur du pseudo', async () => {
  const previous = fakeUser('u-previous');
  const member = fakeUser('u-member');
  db.linkAccount(GUILD_ID, previous.id, 'Notch', 'uuid-1', { verified: true, status: 'verified' });
  db.linkAccount(GUILD_ID, member.id, 'Notch', 'uuid-1', { verified: false, status: 'pending' });

  const interaction = staffInteraction('link-approve', { membre: member });
  await approveCommand.execute(interaction);

  assert.strictEqual(db.getLink(GUILD_ID, previous.id).status, 'linked');
  assert.match(allText(interaction), /n'est plus vérifié/i);
});

test('/link-approve exige la permission Gérer le serveur', async () => {
  const member = fakeUser('u-member');
  db.linkAccount(GUILD_ID, member.id, 'Notch', 'uuid-1', { verified: false, status: 'pending' });

  const interaction = staffInteraction('link-approve', { membre: member });
  interaction.memberPermissions = { has: () => false };
  await approveCommand.execute(interaction);

  assert.match(allText(interaction), /permission/i);
  assert.strictEqual(db.getLink(GUILD_ID, member.id).status, 'pending', 'action appliquée sans permission');
});

test('/link-reject supprime la demande en attente', async () => {
  const member = fakeUser('u-member');
  db.linkAccount(GUILD_ID, member.id, 'Notch', 'uuid-1', { verified: false, status: 'pending' });

  const interaction = staffInteraction('link-reject', { membre: member, raison: 'Pseudo usurpé' });
  await rejectCommand.execute(interaction);

  assert.strictEqual(db.getLink(GUILD_ID, member.id), null);
  assert.strictEqual(interaction.deferred, true);
  assert.strictEqual(interaction.replies.length, 1);
  assert.match(allText(interaction), /Pseudo usurpé/);
});

test('/link-reject n\'efface jamais une liaison déjà active', async () => {
  const member = fakeUser('u-member');
  db.linkAccount(GUILD_ID, member.id, 'Notch', 'uuid-1', { verified: false, status: 'linked' });

  const interaction = staffInteraction('link-reject', { membre: member });
  await rejectCommand.execute(interaction);

  assert.ok(db.getLink(GUILD_ID, member.id), 'liaison active supprimée par erreur');
  assert.match(allText(interaction), /déjà traitée|pas en attente/i);
});

test('/link-reject signale une demande déjà traitée entre-temps', async () => {
  const member = fakeUser('u-member');
  db.linkAccount(GUILD_ID, member.id, 'Notch', 'uuid-1', { verified: false, status: 'pending' });

  const interaction = staffInteraction('link-reject', { membre: member });
  interaction.deferReply = async () => {
    interaction.deferred = true;
    db.rejectLink(GUILD_ID, member.id);
  };

  await rejectCommand.execute(interaction);
  assert.match(allText(interaction), /déjà traitée/i);
});
