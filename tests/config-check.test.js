const test = require('node:test');
const assert = require('node:assert');

const { validateConfig, snowflake } = require('../src/utils/configCheck');

const BASE = {
  dbPath: 'data/nebula.sqlite',
  dashboardEnabled: true,
  dashboardPort: 25718,
  dashboardHost: '0.0.0.0',
  embedColor: 0x2b3038,
  accentColor: 0x1f3a5f,
  errorColor: 0xa8403f,
  successColor: 0x3f7d5c,
  warningColor: 0xa8823c,
  token: 'abc.def.ghi',
  clientId: '123456789012345678',
  guildId: '987654321098765432'
};

test('une configuration complète ne remonte aucun problème', () => {
  assert.deepStrictEqual(validateConfig({ ...BASE }), []);
});

test('sans token, les identifiants Discord ne sont pas exigés', () => {
  const problems = validateConfig({ ...BASE, token: '', clientId: '', guildId: '' });
  assert.deepStrictEqual(problems, []);
});

test('un clientId ou un guildId non neigeux est refusé', () => {
  const problems = validateConfig({ ...BASE, clientId: 'bot', guildId: '123' });
  assert.equal(problems.length, 2);
  assert.match(problems.join(' '), /clientId/);
  assert.match(problems.join(' '), /guildId/);
});

test('un port de site hors bornes est refusé', () => {
  for (const port of [0, 70000, 'abc', 12.5]) {
    const problems = validateConfig({ ...BASE, dashboardPort: port });
    assert.match(problems.join(' '), /dashboardPort/, String(port));
  }
});

test('un site désactivé ignore le port et l’hôte', () => {
  const problems = validateConfig({ ...BASE, dashboardEnabled: false, dashboardPort: 0, dashboardHost: '' });
  assert.deepStrictEqual(problems, []);
});

test('un dbPath vide et une couleur non entière sont signalés', () => {
  const problems = validateConfig({ ...BASE, dbPath: '', errorColor: '#a8403f' });
  assert.match(problems.join(' '), /dbPath/);
  assert.match(problems.join(' '), /errorColor/);
});

test('snowflake reconnaît 17 à 20 chiffres uniquement', () => {
  assert.equal(snowflake('12345678901234567'), true);
  assert.equal(snowflake('12345678901234567890'), true);
  assert.equal(snowflake('1234567890123456'), false);
  assert.equal(snowflake('123456789012345678901'), false);
  assert.equal(snowflake('hello'), false);
  assert.equal(snowflake(undefined), false);
});
