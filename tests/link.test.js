// Liaison Minecraft en serveur cracké : statuts, conflits, demandes en attente.
const test = require('node:test');
const assert = require('node:assert');

const { bootstrapConfig } = require('./helpers/bootstrap');
bootstrapConfig();

const db = require('../src/utils/database');

const GUILD = 'g-test-link';

function reset() {
  for (const table of ['links', 'xp', 'guild_settings', 'guild_features', 'warns', 'tickets', 'auto_roles']) {
    try { db.db.prepare(`DELETE FROM ${table} WHERE guild_id = ?`).run(GUILD); } catch { /* table absente */ }
  }
}

test.beforeEach(reset);
test.after(reset);

test('une liaison prend le statut pending par défaut sur serveur cracké', () => {
  db.linkAccount(GUILD, 'u-1', 'Notch', 'b50ad385-829d-3141-a216-7e7d7539ba7f', {
    verified: false,
    status: 'pending'
  });

  const link = db.getLink(GUILD, 'u-1');
  assert.ok(link, 'liaison introuvable');
  assert.strictEqual(link.mcName, 'Notch');
  assert.strictEqual(link.status, 'pending');
  assert.strictEqual(link.verified, false);
});

test('getClaimedLinkByMCName ignore les demandes en attente', () => {
  db.linkAccount(GUILD, 'u-1', 'Herobrine', 'uuid-1', { verified: false, status: 'pending' });

  assert.strictEqual(db.getClaimedLinkByMCName(GUILD, 'Herobrine'), null);
});

test('getClaimedLinkByMCName renvoie le propriétaire d\'une liaison validée', () => {
  db.linkAccount(GUILD, 'u-1', 'Herobrine', 'uuid-1', { verified: false, status: 'pending' });
  db.linkAccount(GUILD, 'u-2', 'Herobrine', 'uuid-1', { verified: true, status: 'verified' });

  const claimed = db.getClaimedLinkByMCName(GUILD, 'Herobrine');
  assert.strictEqual(claimed?.userId, 'u-2');
});

test('getClaimedLinkByMCName est insensible à la casse', () => {
  db.linkAccount(GUILD, 'u-1', 'Herobrine', 'uuid-1', { verified: true, status: 'verified' });
  assert.strictEqual(db.getClaimedLinkByMCName(GUILD, 'HEROBRINE')?.userId, 'u-1');
});

test('deux demandes en attente sur le même pseudo ne créent pas de faux conflit', () => {
  db.linkAccount(GUILD, 'u-1', 'Steve', 'uuid-1', { verified: false, status: 'pending' });
  db.linkAccount(GUILD, 'u-2', 'Steve', 'uuid-1', { verified: false, status: 'pending' });

  // Aucune des deux n'est prouvée : pas de propriétaire légitime.
  assert.strictEqual(db.getClaimedLinkByMCName(GUILD, 'Steve'), null);
  // Mais chacune sait qu'elle a une demande en attente.
  assert.strictEqual(db.hasPendingLink(GUILD, 'Steve', 'u-1'), true);
  assert.strictEqual(db.hasPendingLink(GUILD, 'Steve', 'u-2'), true);
  // Et pour un troisième membre, le pseudo n'est pas « pris » au sens strict.
  assert.strictEqual(db.getClaimedLinkByMCName(GUILD, 'Steve'), null);
});

test('hasPendingLink ne confond pas les membres', () => {
  db.linkAccount(GUILD, 'u-1', 'Steve', 'uuid-1', { verified: false, status: 'pending' });

  assert.strictEqual(db.hasPendingLink(GUILD, 'Steve', 'u-1'), true);
  assert.strictEqual(db.hasPendingLink(GUILD, 'Steve', 'u-2'), false);
});

test('une liaison validée par le staff sort de l\'état pending', () => {
  db.linkAccount(GUILD, 'u-1', 'Steve', 'uuid-1', { verified: false, status: 'pending' });
  assert.deepStrictEqual(db.getPendingLinks(GUILD).map(l => l.userId), ['u-1']);

  assert.strictEqual(db.approveLink(GUILD, 'u-1'), true);
  const link = db.getLink(GUILD, 'u-1');
  assert.ok(link, 'liaison perdue après approbation');
  assert.strictEqual(link.status, 'verified');
  assert.strictEqual(db.getPendingLinks(GUILD).length, 0);
});

test('approuver une liaison ne prétend pas que Mojang l\'a vérifiée', () => {
  // `verified` atteste de l'identité Mojang, pas de la décision du staff.
  // Le forcer afficherait une vignette de skin cassée dans /whois.
  db.linkAccount(GUILD, 'u-1', 'Steve', 'uuid-1', { verified: false, status: 'pending' });

  db.approveLink(GUILD, 'u-1');
  assert.strictEqual(db.getLink(GUILD, 'u-1').verified, false);
});

test('approuver deux fois la même demande ne modifie rien la seconde fois', () => {
  // Deux staffs peuvent cliquer en même temps : le second doit être informé
  // que la demande est déjà traitée au lieu d'écraser le résultat.
  db.linkAccount(GUILD, 'u-1', 'Steve', 'uuid-1', { verified: false, status: 'pending' });

  assert.strictEqual(db.approveLink(GUILD, 'u-1'), true);
  assert.strictEqual(db.approveLink(GUILD, 'u-1'), false);
});

test('approuver un pseudo déjà validé pour un autre membre rétrograde l\'ancien', () => {
  db.linkAccount(GUILD, 'u-1', 'Herobrine', 'uuid-1', { verified: true, status: 'verified' });
  db.linkAccount(GUILD, 'u-2', 'Herobrine', 'uuid-1', { verified: false, status: 'pending' });

  db.approveLink(GUILD, 'u-2');
  const demoted = db.demoteOtherClaims(GUILD, 'Herobrine', 'u-2');

  assert.deepStrictEqual(demoted, ['u-1']);
  assert.strictEqual(db.getLink(GUILD, 'u-1').status, 'linked');
  assert.strictEqual(db.getLink(GUILD, 'u-2').status, 'verified');
  // Les deux liaisons sont conservées : rien n'est supprimé.
  assert.strictEqual(db.getLinksByMCName(GUILD, 'Herobrine').length, 2);
  // Et le détenteur du pseudo est bien le nouveau.
  assert.strictEqual(db.getLinkByMCName(GUILD, 'Herobrine').userId, 'u-2');
});

test('demoteOtherClaims ne touche pas les autres pseudos', () => {
  db.linkAccount(GUILD, 'u-1', 'Steve', 'uuid-1', { verified: true, status: 'verified' });
  db.linkAccount(GUILD, 'u-2', 'Alex', 'uuid-2', { verified: true, status: 'verified' });

  assert.deepStrictEqual(db.demoteOtherClaims(GUILD, 'Alex', 'u-2'), []);
  assert.strictEqual(db.getLink(GUILD, 'u-1').status, 'verified');
});

test('getLinksByMCName renvoie les liaisons dans l\'ordre chronologique', () => {
  // L'ordre détermine qui est retenu quand aucune liaison n'est validée.
  db.linkAccount(GUILD, 'u-late', 'Steve', 'uuid-1', { verified: false, status: 'linked' });
  db.linkAccount(GUILD, 'u-early', 'Steve', 'uuid-1', { verified: false, status: 'linked' });

  // `linkAccount` réécrit `linked_at` : on force un ordre connu en base.
  db.db.prepare(`UPDATE links SET linked_at = ? WHERE guild_id = ? AND user_id = ?`)
    .run('2024-01-01T00:00:00.000Z', GUILD, 'u-early');
  db.db.prepare(`UPDATE links SET linked_at = ? WHERE guild_id = ? AND user_id = ?`)
    .run('2025-01-01T00:00:00.000Z', GUILD, 'u-late');

  assert.deepStrictEqual(
    db.getLinksByMCName(GUILD, 'steve').map(l => l.userId),
    ['u-early', 'u-late']
  );
});

test('un refus supprime la demande en attente', () => {
  db.linkAccount(GUILD, 'u-1', 'Steve', 'uuid-1', { verified: false, status: 'pending' });

  const result = db.rejectLink?.(GUILD, 'u-1');
  assert.strictEqual(result, true);
  assert.strictEqual(db.getLink(GUILD, 'u-1'), null);
  assert.strictEqual(db.getPendingLinks(GUILD).length, 0);
});

test('getPendingLinks est isolé par serveur', () => {
  db.linkAccount(GUILD, 'u-1', 'Steve', 'uuid-1', { verified: false, status: 'pending' });
  assert.strictEqual(db.getPendingLinks(GUILD).length, 1);
  assert.strictEqual(db.getPendingLinks('g-autre').length, 0);
});

test('unlink retire la liaison', () => {
  db.linkAccount(GUILD, 'u-1', 'Steve', 'uuid-1', { verified: true, status: 'verified' });
  assert.ok(db.getLink(GUILD, 'u-1'));

  db.unlinkAccount(GUILD, 'u-1');
  assert.strictEqual(db.getLink(GUILD, 'u-1'), null);
});

test('la croissance d\'XP est plafonnée au niveau maximum', () => {
  db.addXP('u-xp', GUILD, 10 ** 12);
  const data = db.getXP('u-xp', GUILD);
  assert.strictEqual(data.level, 100, `niveau obtenu : ${data.level}`);
});
