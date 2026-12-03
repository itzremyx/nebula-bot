// Détection du staff : permissions Discord et IDs de rôles configurés,
// jamais le nom des rôles.
const test = require('node:test');
const assert = require('node:assert');
const { Collection } = require('discord.js');

const { bootstrapConfig } = require('./helpers/bootstrap');
const config = bootstrapConfig();

const { isStaffMember } = require('../src/utils/permissions');
const { fakeUser } = require('./helpers/fakes');

const memberWithRoles = (roleIds = []) => ({
  id: 'u-1',
  user: fakeUser('u-1'),
  roles: { cache: new Collection(roleIds.map(id => [id, { id, name: id }])) },
  permissions: { has: () => false }
});

test('staff via la permission Administrateur', () => {
  assert.strictEqual(isStaffMember(memberWithRoles(), { has: p => p === 'Administrator' }), true);
});

test('staff via la permission Gérer les salons', () => {
  assert.strictEqual(isStaffMember(memberWithRoles(), { has: p => p === 'ManageChannels' }), true);
});

test('un membre ordinaire n\'est pas staff', () => {
  assert.strictEqual(isStaffMember(memberWithRoles(), { has: () => false }), false);
});

test('le nom du rôle ne suffit plus à être staff', () => {
  const member = {
    id: 'u-2',
    roles: {
      cache: new Collection([
        ['r-1', { id: 'r-1', name: 'Modérateur Minecraft' }],
        ['r-2', { id: 'r-2', name: 'Staff' }]
      ])
    },
    permissions: { has: () => false }
  };
  assert.strictEqual(isStaffMember(member, { has: () => false }), false);
});

test('un ID de rôle configuré donne le statut staff', () => {
  const previous = config.staffRoleIds;
  config.staffRoleIds = ['r-staff'];
  try {
    assert.strictEqual(isStaffMember(memberWithRoles(['r-staff']), { has: () => false }), true);
    assert.strictEqual(isStaffMember(memberWithRoles(['r-autre']), { has: () => false }), false);
  } finally {
    config.staffRoleIds = previous;
  }
});

test('ne casse pas si le membre est absent', () => {
  assert.strictEqual(isStaffMember(null, null), false);
  assert.strictEqual(isStaffMember(undefined, undefined), false);
});

test('retombe sur les permissions du membre quand memberPermissions est null', () => {
  const member = {
    id: 'u-3',
    roles: { cache: new Collection() },
    permissions: { has: p => p === 'ManageChannels' }
  };
  assert.strictEqual(isStaffMember(member, null), true);
});
