// Chargement réel de tous les modules + validité des builders.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { PermissionFlagsBits, Collection } = require('discord.js');

const { bootstrapConfig, ROOT } = require('./helpers/bootstrap');
const config = bootstrapConfig();

function loadModules(dir, collection) {
  const found = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) { found.push(...loadModules(full, collection)); continue; }
    if (!entry.name.endsWith('.js')) continue;

    const mod = require(full);
    if (mod.data && mod.execute) collection.set(mod.data.name, mod);
    found.push({ file: entry.name, mod });
  }
  return found;
}

const commands = new Collection();
const commandModules = loadModules(path.join(ROOT, 'src', 'commands'), commands);
const eventModules = loadModules(path.join(ROOT, 'src', 'events'), new Collection());

test('toutes les commandes se chargent sans erreur', () => {
  assert.ok(commandModules.length > 30, `seulement ${commandModules.length} modules`);
  assert.strictEqual(commands.size, commandModules.filter(m => m.mod.data).length);
});

test('chaque builder est sérialisable et valide', () => {
  for (const [, cmd] of commands) {
    const json = cmd.data.toJSON();
    assert.ok(json.name, 'nom manquant');
    assert.ok(json.description, `description manquante pour /${json.name}`);
    assert.ok(json.description.length <= 100, `description trop longue : /${json.name}`);
  }
});

test('aucun doublon de nom de commande', () => {
  const names = commandModules.filter(m => m.mod.data).map(m => m.mod.data.name);
  assert.strictEqual(new Set(names).size, names.length, `doublons : ${names.join(', ')}`);
});

test('chaque commande expose une fonction execute', () => {
  for (const [name, cmd] of commands) {
    assert.strictEqual(typeof cmd.execute, 'function', `/${name}`);
  }
});

test('chaque événement a un nom et une fonction execute', () => {
  for (const { mod } of eventModules) {
    assert.ok(mod.name, 'événement sans nom');
    assert.strictEqual(typeof mod.execute, 'function', `événement ${mod.name}`);
  }
});

test('les commandes de modération déclarent une permission par défaut', () => {
  const dir = path.join(ROOT, 'src', 'commands', 'moderation');
  const missing = [];
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith('.js')) continue;
    const json = require(path.join(dir, file)).data.toJSON();
    if (json.default_member_permissions === undefined) missing.push(file);
  }
  assert.deepStrictEqual(missing, [], `sans permission : ${missing.join(', ')}`);
});

test('permissions par défaut attendues commande par commande', () => {
  const expected = {
    ban: 'BanMembers',
    unban: 'BanMembers',
    kick: 'KickMembers',
    warn: 'ModerateMembers',
    warns: 'ModerateMembers',
    clearwarns: 'ModerateMembers',
    timeout: 'ModerateMembers',
    untimeout: 'ModerateMembers',
    purge: 'ManageMessages',
    slowmode: 'ManageChannels',
    addrole: 'ManageRoles',
    removerole: 'ManageRoles',
    setup: 'Administrator'
  };

  for (const [name, perm] of Object.entries(expected)) {
    const cmd = commands.get(name);
    assert.ok(cmd, `/${name} introuvable`);
    const json = cmd.data.toJSON();
    assert.strictEqual(
      json.default_member_permissions,
      String(PermissionFlagsBits[perm]),
      `/${name} devrait exiger ${perm}`
    );
  }
});

test('les clés de config mortes ont été retirées', () => {
  assert.strictEqual(config.EMOJIS, undefined, 'config.EMOJIS est un doublon de utils/embeds.js');
  assert.strictEqual(config.intents, undefined, 'les intents sont définis dans index.js');
});

test('les clés de config utiles sont présentes et exploitées', () => {
  assert.strictEqual(typeof config.dbPath, 'string');
  assert.strictEqual(typeof config.maxPurgeCount, 'number');
  assert.strictEqual(typeof config.transcriptRetentionDays, 'number');
  assert.ok(Array.isArray(config.staffRoleIds));
});

test('chaque option de slash command respecte les limites Discord', () => {
  for (const [name, cmd] of commands) {
    const walk = (options = []) => {
      for (const opt of options) {
        assert.ok(opt.name.length <= 32, `/${name} : option trop longue ${opt.name}`);
        assert.ok(
          opt.description.length <= 100,
          `/${name} : description d'option trop longue (${opt.description.length})`
        );
        if (opt.options) walk(opt.options);
      }
    };
    walk(cmd.data.toJSON().options);
  }
});
