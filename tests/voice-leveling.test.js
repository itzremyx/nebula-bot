// XP vocal : durée mesurée en session, bonus partage d'écran et caméra.
const test = require('node:test');
const assert = require('node:assert');
const { Collection } = require('discord.js');

const { bootstrapConfig } = require('./helpers/bootstrap');
bootstrapConfig();

const { setGuildFeature, getXP } = require('../src/utils/database');
const voice = require('../src/events/voiceLeveling');

const GUILD = 'g-voice';
const MINUTE = 60 * 1000;

/** Faux client Discord : seule la résolution du serveur est utilisée. */
function fakeClient() {
  return { guilds: { cache: new Collection() } };
}

test('le multiplicateur suit écran puis caméra', () => {
  assert.strictEqual(voice.voiceMultiplier({ streaming: false, camera: false }), 1);
  assert.strictEqual(voice.voiceMultiplier({ streaming: true, camera: false }), 2);
  assert.strictEqual(voice.voiceMultiplier({ streaming: false, camera: true }), 3);
  assert.strictEqual(voice.voiceMultiplier({ streaming: true, camera: true }), 3);
});

test('le gain vocal suit la durée et les bonus', () => {
  const base = { streaming: false, camera: false };

  assert.strictEqual(voice.voiceXpFor(0, base), 0);
  assert.strictEqual(voice.voiceXpFor(MINUTE - 1, base), 0, 'moins d\'une minute ne rapporte rien');
  assert.strictEqual(voice.voiceXpFor(MINUTE, base), 2);
  assert.strictEqual(voice.voiceXpFor(5 * MINUTE, base), 10);
  assert.strictEqual(voice.voiceXpFor(5 * MINUTE, { streaming: true, camera: false }), 20);
  assert.strictEqual(voice.voiceXpFor(5 * MINUTE, { streaming: false, camera: true }), 30);
  assert.strictEqual(voice.voiceXpFor(90 * 1000, base), 2, 'les secondes incomplètes sont ignorées');
});

test('une arrivée en vocal ouvre une session', async () => {
  setGuildFeature(GUILD, 'xp_enabled', 'true');
  voice.sessions.clear();

  const client = fakeClient();
  const guild = { id: GUILD, client };
  const member = { id: 'u-voice-a', user: { bot: false } };

  await voice.execute(
    { guild, member, channelId: null },
    { guild, member, channelId: 'chan-1', streaming: false, selfVideo: false }
  );

  const session = voice.sessions.get(`${GUILD}-u-voice-a`);
  assert.ok(session, 'la session doit exister');
  assert.strictEqual(session.channelId, 'chan-1');
  assert.strictEqual(session.streaming, false);

  // Un changement de stream met à jour les bonus sans recréer la session.
  await voice.execute(
    { guild, member, channelId: 'chan-1', streaming: false, selfVideo: false },
    { guild, member, channelId: 'chan-1', streaming: true, selfVideo: false }
  );
  assert.strictEqual(voice.sessions.get(`${GUILD}-u-voice-a`).streaming, true);

  voice.sessions.clear();
  voice.resetTicker();
});

test('verser une session crédite l\'XP accumulé', () => {
  voice.sessions.clear();

  const session = {
    guildId: GUILD,
    userId: 'u-voice-b',
    channelId: 'chan-1',
    since: Date.now(),
    lastAwarded: 0,
    streaming: true,
    camera: false
  };
  voice.sessions.set(`${GUILD}-u-voice-b`, session);

  // Trois minutes de partage d'écran : 3 × 2 × 2 = 12 XP.
  const flushed = voice.flushSession(session, 3 * MINUTE);

  assert.strictEqual(flushed.result.xp, 12);
  assert.strictEqual(flushed.userId, 'u-voice-b');
  assert.strictEqual(getXP('u-voice-b', GUILD).xp, 12);
  assert.strictEqual(session.lastAwarded, 3 * MINUTE, 'les tranches versées ne comptent plus');

  // Deuxième versement immédiat : rien de plus à donner.
  assert.strictEqual(voice.flushSession(session, 3 * MINUTE + 1000), null);

  voice.sessions.clear();
});

test('une session trop courte ne rapporte rien', () => {
  setGuildFeature(GUILD, 'xp_enabled', 'true');
  voice.sessions.clear();

  voice.sessions.set(`${GUILD}-u-voice-c`, {
    guildId: GUILD,
    userId: 'u-voice-c',
    channelId: 'chan-1',
    since: Date.now(),
    lastAwarded: Date.now(),
    streaming: false,
    camera: false
  });

  const result = voice.endSession(fakeClient(), `${GUILD}-u-voice-c`);

  assert.strictEqual(result, null);
  assert.strictEqual(getXP('u-voice-c', GUILD).xp, 0);
  assert.strictEqual(voice.sessions.has(`${GUILD}-u-voice-c`), false, 'la session est oubliée');
});

test('la progression coupée interrompt le suivi vocal', async () => {
  setGuildFeature(GUILD, 'xp_enabled', 'false');
  voice.sessions.clear();

  const client = fakeClient();
  const guild = { id: GUILD, client };
  const member = { id: 'u-voice-d', user: { bot: false } };

  await voice.execute(
    { guild, member, channelId: null },
    { guild, member, channelId: 'chan-1', streaming: false, selfVideo: false }
  );

  assert.strictEqual(voice.sessions.size, 0, 'aucune session sans progression activée');
});

/** Faux serveur avec un cache d'états vocaux : `members` = { userId: channelId }. */
function fakeGuildWithVoice(client, members) {
  const voiceStates = {
    cache: new Collection(
      Object.entries(members).map(([userId, channelId]) => [
        userId,
        { channelId, member: { id: userId, user: { bot: false } } }
      ])
    )
  };
  const guild = { id: GUILD, client, voiceStates };
  client.guilds.cache.set(GUILD, guild);
  return guild;
}

test('un membre seul dans le salon ne gagne rien', () => {
  setGuildFeature(GUILD, 'xp_enabled', 'true');
  voice.sessions.clear();

  const client = fakeClient();
  const guild = fakeGuildWithVoice(client, { 'u-solo': 'chan-solo' });
  const session = {
    guildId: GUILD,
    userId: 'u-solo',
    channelId: 'chan-solo',
    since: Date.now(),
    lastAwarded: 0,
    streaming: false,
    camera: false,
    client
  };
  voice.sessions.set(`${GUILD}-u-solo`, session);

  assert.strictEqual(voice.flushSession(session, 5 * MINUTE), null);
  assert.strictEqual(getXP('u-solo', GUILD).xp, 0);
  assert.strictEqual(session.lastAwarded, 5 * MINUTE, 'le temps passe même sans XP');

  // Un second membre arrive : le temps suivant compte de nouveau.
  guild.voiceStates.cache.set('u-other', { channelId: 'chan-solo', member: { id: 'u-other', user: { bot: false } } });
  const flushed = voice.flushSession(session, 6 * MINUTE);
  assert.strictEqual(flushed.result.xp, 2, 'une minute à deux vaut 2 XP');

  voice.sessions.clear();
});

test('un membre en sourdine ne gagne rien', () => {
  setGuildFeature(GUILD, 'xp_enabled', 'true');
  voice.sessions.clear();

  const client = fakeClient();
  const guild = fakeGuildWithVoice(client, { 'u-deaf': 'chan-2', 'u-pal': 'chan-2' });
  const session = {
    guildId: GUILD,
    userId: 'u-deaf',
    channelId: 'chan-2',
    since: Date.now(),
    lastAwarded: 0,
    streaming: false,
    camera: false,
    deaf: true,
    client
  };

  assert.strictEqual(voice.flushSession(session, 4 * MINUTE), null);
  assert.strictEqual(getXP('u-deaf', GUILD).xp, 0);

  // Fin de la sourdine : elle est répercutée par l'événement vocal.
  session.deaf = false;
  assert.strictEqual(voice.flushSession(session, 5 * MINUTE).result.xp, 2);

  assert.strictEqual(guild.voiceStates.cache.size, 2);
  voice.sessions.clear();
});

test('le passage en AFK ferme la session et verse ce qui est dû', async () => {
  setGuildFeature(GUILD, 'xp_enabled', 'true');
  voice.sessions.clear();

  const client = fakeClient();
  const guild = fakeGuildWithVoice(client, { 'u-afk': 'chan-3', 'u-pal': 'chan-3' });
  guild.afkChannelId = 'chan-afk';
  const member = { id: 'u-afk', user: { bot: false } };

  await voice.execute(
    { guild, member, channelId: null },
    { guild, member, channelId: 'chan-3', streaming: false, selfVideo: false, selfDeaf: false }
  );
  assert.ok(voice.sessions.has(`${GUILD}-u-afk`));

  // Session mûre : on antidate le début pour dépasser le minimum.
  const session = voice.sessions.get(`${GUILD}-u-afk`);
  session.since = Date.now() - 5 * MINUTE;
  session.lastAwarded = Date.now() - 3 * MINUTE;

  await voice.execute(
    { guild, member, channelId: 'chan-3', streaming: false, selfVideo: false },
    { guild, member, channelId: 'chan-afk', streaming: false, selfVideo: false, selfDeaf: false }
  );

  assert.strictEqual(voice.sessions.has(`${GUILD}-u-afk`), false, 'le suivi est abandonné en AFK');
  assert.strictEqual(getXP('u-afk', GUILD).xp, 6, 'les trois minutes hors AFK sont versées');

  voice.sessions.clear();
  voice.resetTicker();
});

test('une arrivée en sourdine ouvre une session sans crédit', async () => {
  setGuildFeature(GUILD, 'xp_enabled', 'true');
  voice.sessions.clear();

  const client = fakeClient();
  const guild = fakeGuildWithVoice(client, { 'u-mute': 'chan-4' });
  const member = { id: 'u-mute', user: { bot: false } };

  await voice.execute(
    { guild, member, channelId: null },
    { guild, member, channelId: 'chan-4', streaming: false, selfVideo: false, selfDeaf: true }
  );

  assert.strictEqual(voice.sessions.get(`${GUILD}-u-mute`).deaf, true);

  voice.sessions.clear();
  voice.resetTicker();
});

test('un bot ne gagne jamais d\'XP vocal', async () => {
  setGuildFeature(GUILD, 'xp_enabled', 'true');
  voice.sessions.clear();

  const client = fakeClient();
  const guild = { id: GUILD, client };
  const member = { id: 'u-bot', user: { bot: true } };

  await voice.execute(
    { guild, member, channelId: null },
    { guild, member, channelId: 'chan-1', streaming: true, selfVideo: true }
  );

  assert.strictEqual(voice.sessions.size, 0);
  voice.resetTicker();
});
