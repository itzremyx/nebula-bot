// Handlers de robustesse du process : promesse rejetée, exception, SIGINT.
const test = require('node:test');
const assert = require('node:assert');

const { bootstrapConfig } = require('./helpers/bootstrap');
bootstrapConfig();

// Les handlers sont invoqués directement (via process.listeners) plutôt
// qu'émis : `process.emit('uncaughtException')` remonte aussi au runner de
// tests, qui le traite comme un échec.
const { installProcessHandlers, SIGNALS } = require('../src/utils/process');

const logger = require('../src/utils/logger');
const originalLogger = { ...logger };
function silenceLogger() {
  for (const level of ['info', 'warn', 'error', 'debug']) {
    logger[level] = () => {};
  }
  return () => Object.assign(logger, originalLogger);
}

function captureHandlers(options = {}) {
  const before = {
    rejection: process.listenerCount('unhandledRejection'),
    exception: process.listenerCount('uncaughtException'),
    signals: Object.fromEntries(SIGNALS.map(s => [s, process.listenerCount(s)]))
  };

  const uninstall = installProcessHandlers(options);

  const newListener = (event, countBefore) => process.listeners(event)[countBefore];

  const handlers = {
    rejection: newListener('unhandledRejection', before.rejection),
    exception: newListener('uncaughtException', before.exception),
    signals: Object.fromEntries(SIGNALS.map(s => [s, newListener(s, before.signals[s])]))
  };

  return { handlers, uninstall, before };
}

test('les signaux arrêtent proprement le bot', () => {
  assert.deepStrictEqual(SIGNALS, ['SIGINT', 'SIGTERM']);
});

test('les handlers sont bien enregistrés puis retirés', () => {
  const restore = silenceLogger();
  const { uninstall, before } = captureHandlers({});
  try {
    assert.strictEqual(process.listenerCount('unhandledRejection'), before.rejection + 1);
    assert.strictEqual(process.listenerCount('uncaughtException'), before.exception + 1);
    for (const signal of SIGNALS) {
      assert.strictEqual(process.listenerCount(signal), before.signals[signal] + 1, signal);
    }
  } finally {
    uninstall();
    restore();
  }

  assert.strictEqual(process.listenerCount('unhandledRejection'), before.rejection);
  assert.strictEqual(process.listenerCount('uncaughtException'), before.exception);
  for (const signal of SIGNALS) {
    assert.strictEqual(process.listenerCount(signal), before.signals[signal], signal);
  }
});

test('un rejet non géré est journalisé sans tuer le process', () => {
  const restore = silenceLogger();
  const messages = [];
  logger.error = msg => messages.push(msg);

  let exited = false;
  const { handlers, uninstall } = captureHandlers({ exit: () => { exited = true; } });
  try {
    handlers.rejection(new Error('boum'), Promise.resolve());
    assert.strictEqual(exited, false, 'un rejet ne doit pas déclencher process.exit');
    assert.strictEqual(messages.length, 1);
    assert.match(messages[0], /Promesse rejetée non gérée/);
    assert.match(messages[0], /boum/);
  } finally {
    uninstall();
    restore();
  }
});

test('un rejet non-Error est quand même journalisé', () => {
  const restore = silenceLogger();
  const messages = [];
  logger.error = msg => messages.push(msg);

  const { handlers, uninstall } = captureHandlers({ exit: () => {} });
  try {
    handlers.rejection('juste une chaîne', Promise.resolve());
    assert.match(messages[0], /juste une chaîne/);
  } finally {
    uninstall();
    restore();
  }
});

test('une exception non gérée ferme le client et la base, puis sort en erreur', async () => {
  const restore = silenceLogger();
  const calls = [];
  let exitCode = null;

  const { handlers, uninstall } = captureHandlers({
    client: { destroy: async () => { calls.push('destroy'); } },
    closeDatabase: () => { calls.push('close'); },
    exit: code => { exitCode = code; }
  });

  try {
    handlers.exception(new Error('crash'));
    await new Promise(resolve => setImmediate(resolve));
  } finally {
    uninstall();
    restore();
  }

  assert.deepStrictEqual(calls, ['destroy', 'close']);
  assert.strictEqual(exitCode, 1, 'une exception non gérée doit sortir en erreur');
});

test('SIGINT ferme le client et la base puis sort en code 0', async () => {
  const restore = silenceLogger();
  const calls = [];
  let exitCode = null;

  const { handlers, uninstall } = captureHandlers({
    client: { destroy: async () => { calls.push('destroy'); } },
    closeDatabase: () => { calls.push('close'); },
    exit: code => { exitCode = code; }
  });

  try {
    handlers.signals.SIGINT();
    await new Promise(resolve => setImmediate(resolve));
  } finally {
    uninstall();
    restore();
  }

  assert.deepStrictEqual(calls, ['destroy', 'close']);
  assert.strictEqual(exitCode, 0);
});

test('SIGTERM est traité comme SIGINT', async () => {
  const restore = silenceLogger();
  let exitCode = null;

  const { handlers, uninstall } = captureHandlers({
    client: { destroy: async () => {} },
    closeDatabase: () => {},
    exit: code => { exitCode = code; }
  });

  try {
    handlers.signals.SIGTERM();
    await new Promise(resolve => setImmediate(resolve));
  } finally {
    uninstall();
    restore();
  }

  assert.strictEqual(exitCode, 0);
});

test('un client Discord en échec ne bloque pas l\'arrêt', async () => {
  const restore = silenceLogger();
  let exitCode = null;
  let closed = false;

  const { handlers, uninstall } = captureHandlers({
    client: { destroy: async () => { throw new Error('déjà détruit'); } },
    closeDatabase: () => { closed = true; },
    exit: code => { exitCode = code; }
  });

  try {
    handlers.signals.SIGINT();
    await new Promise(resolve => setImmediate(resolve));
  } finally {
    uninstall();
    restore();
  }

  assert.strictEqual(closed, true, 'la base doit être fermée malgré tout');
  assert.strictEqual(exitCode, 0);
});

test('un double arrêt n\'appelle la sortie qu\'une fois', async () => {
  const restore = silenceLogger();
  let exitCount = 0;

  const { handlers, uninstall } = captureHandlers({
    client: { destroy: async () => {} },
    closeDatabase: () => {},
    exit: () => { exitCount += 1; }
  });

  try {
    handlers.signals.SIGINT();
    handlers.signals.SIGINT();
    await new Promise(resolve => setImmediate(resolve));
  } finally {
    uninstall();
    restore();
  }

  assert.strictEqual(exitCount, 1);
});

test('sans client ni base, l\'arrêt ne crashe pas', async () => {
  const restore = silenceLogger();
  let exitCode = null;

  const { handlers, uninstall } = captureHandlers({ exit: code => { exitCode = code; } });

  try {
    handlers.signals.SIGINT();
    await new Promise(resolve => setImmediate(resolve));
  } finally {
    uninstall();
    restore();
  }

  assert.strictEqual(exitCode, 0);
});
