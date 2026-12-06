// Routeur d'interactions : c'est lui qui décide quelle commande tourne et ce
// qui se passe quand une commande lève. Une erreur non attrapée ici remonterait
// au processus, que `src/utils/process.js` arrête sur `uncaughtException`.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { bootstrapConfig } = require('./helpers/bootstrap');

const LOG_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'nebula-router-logs-'));
fs.writeFileSync(path.join(LOG_DIR, 'bot.log'), '', 'utf8');
const config = bootstrapConfig({ logDir: LOG_DIR });

const database = require('../src/utils/database');
const router = require('../src/events/interactionCreate');
const { fakeInteraction, fakeGuild, fakeUser, fakeChannel } = require('./helpers/fakes');

/** Interaction de commande slash branchée sur un registre de commandes donné. */
function slashInteraction(commandName, command, extra = {}) {
  const guild = fakeGuild({ id: extra.guildId ?? 'g-router' });
  const interaction = fakeInteraction({
    command: commandName,
    user: fakeUser('u-router'),
    guild,
    channel: fakeChannel(),
    options: extra.options ?? {},
    permissions: extra.permissions ?? ['Administrator']
  });
  interaction.client = {
    commands: new Map(command ? [[commandName, command]] : []),
    channels: { fetch: async () => null }
  };
  interaction.isChatInputCommand = () => true;
  interaction.isStringSelectMenu = () => false;
  interaction.isRoleSelectMenu = () => false;
  interaction.isChannelSelectMenu = () => false;
  interaction.isButton = () => false;
  return interaction;
}

test('le routeur appelle la commande enregistrée sous ce nom', async () => {
  let seen = null;
  const command = {
    data: { name: 'test' },
    async execute(interaction) {
      seen = interaction.commandName;
    }
  };

  const interaction = slashInteraction('test', command);
  await router.execute(interaction);

  assert.equal(seen, 'test');
});

test('une commande inconnue ne répond rien et ne lève pas', async () => {
  const interaction = slashInteraction('inexistante', null);
  await assert.doesNotReject(() => router.execute(interaction));
  assert.equal(interaction.replies.length, 0);
});

test('une commande qui lève obtient une réponse d\'erreur, pas un crash', async () => {
  const command = {
    data: { name: 'casse' },
    async execute() {
      throw new Error('boum (test)');
    }
  };

  const interaction = slashInteraction('casse', command);
  await assert.doesNotReject(() => router.execute(interaction));

  assert.equal(interaction.replies.length, 1);
  assert.match(interaction.replies[0].content, /erreur est survenue/);
  assert.equal(interaction.replies[0].ephemeral, true);
});

test('après un deferReply, l\'erreur part en followUp', async () => {
  const command = {
    data: { name: 'casse-apres-defer' },
    async execute(interaction) {
      await interaction.deferReply();
      throw new Error('boum (test)');
    }
  };

  const interaction = slashInteraction('casse-apres-defer', command);
  const sent = [];
  const original = interaction.followUp;
  interaction.followUp = async payload => {
    sent.push(payload);
    return original.call(interaction, payload);
  };

  await router.execute(interaction);

  assert.equal(sent.length, 1, 'une réponse différée impose followUp');
  assert.match(sent[0].content, /erreur est survenue/);
});

test('un vote de suggestion est traité avant la branche staff', async () => {
  // Sans ça, `suggest_` exigerait ManageMessages et un simple membre ne
  // pourrait pas voter. Un votant sans permission doit donc être accepté.
  const guild = fakeGuild({ id: 'g-vote' });
  const messageId = '123456789012345678';
  let edited = null;

  const channel = fakeChannel('chan-vote');
  channel.messages = {
    fetch: async () => ({
      components: [],
      edit: async payload => { edited = payload; }
    })
  };

  const interaction = fakeInteraction({
    command: null,
    user: fakeUser('u-votant'),
    guild,
    channel,
    permissions: []
  });
  interaction.client = { commands: new Map(), channels: { fetch: async () => null } };
  interaction.isChatInputCommand = () => false;
  interaction.isStringSelectMenu = () => false;
  interaction.isRoleSelectMenu = () => false;
  interaction.isChannelSelectMenu = () => false;
  interaction.isButton = () => true;
  interaction.customId = `suggest_vote_up_${messageId}`;

  database.createSuggestion?.(messageId, 'g-vote', 'u-auteur', 'Idée de test', channel.id);

  await router.execute(interaction);

  const votes = database.getSuggestionVotes(messageId);
  assert.equal(votes.up, 1, 'le vote doit être enregistré');
  assert.ok(edited, 'le message doit être rafraîchi');
});

test('un vote sur un identifiant non numérique est ignoré sans bruit', async () => {
  const guild = fakeGuild({ id: 'g-vote-2' });
  const channel = fakeChannel('chan-vote-2');
  channel.messages = { fetch: async () => { throw new Error('ne doit pas être lu'); } };

  const interaction = fakeInteraction({
    command: null,
    user: fakeUser('u-votant-2'),
    guild,
    channel,
    permissions: []
  });
  interaction.client = { commands: new Map(), channels: { fetch: async () => null } };
  interaction.isChatInputCommand = () => false;
  interaction.isStringSelectMenu = () => false;
  interaction.isRoleSelectMenu = () => false;
  interaction.isChannelSelectMenu = () => false;
  interaction.isButton = () => true;
  interaction.customId = 'suggest_vote_up_abc';

  await assert.doesNotReject(() => router.execute(interaction));
});

test('un bouton qui lève obtient une réponse d\'erreur, pas un crash', async () => {
  // `createTicketChannel` appelle `guild.channels.create`, que le faux serveur
  // n'implémente pas : la branche bouton lève donc pour de vrai. Sans le filet
  // du routeur, cette erreur remonterait au processus et arrêterait le bot.
  const guild = fakeGuild({ id: 'g-bouton' });
  const interaction = fakeInteraction({
    command: null,
    user: fakeUser('u-ticket'),
    guild,
    channel: fakeChannel('chan-bouton'),
    permissions: []
  });
  interaction.client = { commands: new Map(), channels: { fetch: async () => null } };
  interaction.isChatInputCommand = () => false;
  interaction.isStringSelectMenu = () => false;
  interaction.isRoleSelectMenu = () => false;
  interaction.isChannelSelectMenu = () => false;
  interaction.isButton = () => true;
  interaction.customId = 'ticket_stuff';

  await assert.doesNotReject(() => router.execute(interaction));

  assert.equal(interaction.replies.length, 1);
  assert.match(interaction.replies[0].content, /erreur est survenue/);
  assert.equal(interaction.replies[0].ephemeral, true);
});

test('un menu déroulant qui lève est rattrapé de la même façon', async () => {
  const guild = fakeGuild({ id: 'g-menu-casse' });
  const interaction = fakeInteraction({
    command: null,
    user: fakeUser('u-menu'),
    guild,
    channel: fakeChannel('chan-menu'),
    permissions: ['Administrator']
  });
  interaction.client = { commands: new Map(), channels: { fetch: async () => null } };
  interaction.isChatInputCommand = () => false;
  interaction.isStringSelectMenu = () => true;
  interaction.isRoleSelectMenu = () => false;
  interaction.isChannelSelectMenu = () => false;
  interaction.isButton = () => false;
  interaction.customId = 'setup_main';
  interaction.values = ['ticket'];
  // `createPanel(interaction.channel)` publie dans le salon courant ; ici
  // l'envoi échoue, comme si le salon venait d'être supprimé.
  interaction.channel.send = async () => {
    throw new Error('salon introuvable (test)');
  };

  await assert.doesNotReject(() => router.execute(interaction));
  assert.equal(interaction.replies.length, 1);
  assert.match(interaction.replies[0].content, /erreur est survenue/);
});

test('un menu de configuration refuse un membre non administrateur', async () => {
  const guild = fakeGuild({ id: 'g-setup' });
  const interaction = fakeInteraction({
    command: null,
    user: fakeUser('u-nonstaff'),
    guild,
    channel: fakeChannel(),
    permissions: []
  });
  interaction.client = { commands: new Map(), channels: { fetch: async () => null } };
  interaction.isChatInputCommand = () => false;
  interaction.isStringSelectMenu = () => true;
  interaction.isRoleSelectMenu = () => false;
  interaction.isChannelSelectMenu = () => false;
  interaction.isButton = () => false;
  interaction.customId = 'setup_main';
  interaction.values = ['logs'];

  await router.execute(interaction);

  assert.equal(interaction.replies.length, 1);
  assert.match(interaction.replies[0].embeds[0].data.title, /❌/);
  assert.equal(interaction.replies[0].ephemeral, true);
});

test('le menu d\'aide est accessible sans permission', async () => {
  // Le handler d'aide est branché AVANT le garde Administrator : s'il passait
  // derrière, `/help` serait utilisable mais son menu refusé.
  const guild = fakeGuild({ id: 'g-help' });
  const interaction = fakeInteraction({
    command: null,
    user: fakeUser('u-membre'),
    guild,
    channel: fakeChannel(),
    permissions: []
  });
  // Une commande réelle : sans elle la catégorie n'existe pas et le menu
  // répondrait « catégorie introuvable », ce qui ne prouverait rien.
  const rank = { data: { name: 'rank', description: 'Progression' } };
  interaction.client = { commands: new Map([['rank', rank]]), channels: { fetch: async () => null } };
  interaction.isChatInputCommand = () => false;
  interaction.isStringSelectMenu = () => true;
  interaction.isRoleSelectMenu = () => false;
  interaction.isChannelSelectMenu = () => false;
  interaction.isButton = () => false;
  interaction.customId = 'help_category';
  interaction.values = ['progression'];

  await router.execute(interaction);

  assert.equal(interaction.replies.length, 1);
  // Une réponse d'aide, pas un refus de droit.
  assert.equal(interaction.replies[0].embeds?.[0]?.data?.title?.includes('❌'), false);
});
