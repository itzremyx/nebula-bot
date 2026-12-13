const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const { Collection } = require('discord.js');

const { buildTranscript, pruneTranscripts } = require('../src/utils/transcript');

const created = [];

function fakeMessage(id, {
  content = '',
  createdTimestamp = Date.now(),
  attachments = [],
  embeds = []
} = {}) {
  return {
    id,
    content,
    createdTimestamp,
    author: {
      tag: 'Alice#0001',
      displayAvatarURL: () => 'https://example.com/a.png'
    },
    attachments: new Collection(attachments.map((a, i) => [String(i), a])),
    embeds
  };
}

function fakeChannel(id, batches, { name = 'ticket-alice' } = {}) {
  let call = 0;
  return {
    id,
    name,
    messages: {
      fetch: async () => {
        const batch = batches[call] ?? new Collection();
        call += 1;
        return batch;
      }
    }
  };
}

test.after(() => {
  for (const file of created) {
    try { fs.rmSync(file, { force: true }); } catch { }
  }
});

test('buildTranscript assemble le HTML, échappe et remplace les mentions', async () => {
  const messages = new Collection([
    ['1', fakeMessage('1', {
      content: '<script>alert(1)</script> <@123> `code`',
      createdTimestamp: 1_700_000_000_000,
      attachments: [{ url: 'https://example.com/file?a=1&b=2', name: 'photo<1>.png' }],
      embeds: [{
        author: { name: 'Bot' },
        title: 'Titre <embed>',
        description: 'Desc `inline`',
        fields: [{ name: 'Champ', value: 'Valeur' }]
      }]
    })],
    ['2', fakeMessage('2', { content: 'Bonjour', createdTimestamp: 1_700_000_001_000 })]
  ]);

  const channel = fakeChannel('chan-transcript-1', [messages, new Collection()]);
  const result = await buildTranscript(channel, {
    category: 'Stuff',
    userEntry: 'alice',
    createdAt: '2026-01-01T10:00:00.000Z'
  });
  created.push(result.filePath);

  assert.equal(result.messageCount, 2);
  assert.ok(fs.existsSync(result.filePath));

  assert.match(result.html, /Alice#0001/);
  assert.ok(!result.html.includes('<script>alert(1)</script>'), 'le HTML brut doit être échappé');
  assert.match(result.html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(result.html, /<span class="mention">@123<\/span>/);
  assert.match(result.html, /<code>code<\/code>/);
  assert.match(result.html, /photo&lt;1&gt;\.png/);
  assert.match(result.html, /Titre &lt;embed&gt;/);
  assert.match(result.html, /<div class="embed-field">/);
  assert.match(result.html, /Stuff/);
  assert.match(result.html, /alice/);
});

test('buildTranscript gère un ticket vide', async () => {
  const channel = fakeChannel('chan-transcript-empty', [new Collection()]);
  const result = await buildTranscript(channel, {});
  created.push(result.filePath);

  assert.equal(result.messageCount, 0);
  assert.match(result.html, /Aucun message dans ce ticket\./);
});

test('pruneTranscripts supprime les fichiers au-delà de la rétention', async () => {
  const channel = fakeChannel('chan-transcript-old', [new Collection()]);
  const result = await buildTranscript(channel, {});
  assert.ok(fs.existsSync(result.filePath));

  const old = Date.now() - 40 * 24 * 60 * 60 * 1000;
  fs.utimesSync(result.filePath, old / 1000, old / 1000);

  const removed = pruneTranscripts(30);
  assert.ok(removed >= 1);
  assert.ok(!fs.existsSync(result.filePath));
});

test('pruneTranscripts ignore les fichiers récents', async () => {
  const channel = fakeChannel('chan-transcript-fresh', [new Collection()]);
  const result = await buildTranscript(channel, {});
  created.push(result.filePath);

  pruneTranscripts(30);
  assert.ok(fs.existsSync(result.filePath));
});
