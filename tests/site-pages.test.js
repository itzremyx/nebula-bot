// Harnais de test : exécute les scripts réels de site/*.html dans un DOM minimal.
// Sert uniquement à vérifier que la page calcule ce qu'elle prétend calculer.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

// --- DOM factice minimal ---------------------------------------------------
function makeNode(tag = 'div') {
  const node = {
    tagName: tag.toUpperCase(),
    children: [],
    _text: '',
    className: '',
    dataset: {},
    style: {},
    type: '',
    value: '',
    placeholder: '',
    hidden: false,
    attrs: {},
    listeners: {},
    // Un DocumentFragment est aplati à l'insertion : ses enfants remplacent
    // le fragment lui-même, comme dans un vrai navigateur.
    appendChild(child) {
      if (child.tagName === 'FRAGMENT') {
        this.children.push(...child.children);
      } else {
        this.children.push(child);
      }
      return child;
    },
    append(...kids) {
      for (const k of kids) {
        if (k.tagName === 'FRAGMENT') this.children.push(...k.children);
        else this.children.push(k);
      }
    },
    replaceChildren(...kids) {
      this.children = kids.flatMap((k) => (k?.tagName === 'FRAGMENT' ? k.children : [k]));
    },
    insertAdjacentHTML(_pos, html) {
      this.html = html;
    },
    setAttribute(k, v) {
      this.attrs[k] = String(v);
    },
    getAttribute(k) {
      return this.attrs[k];
    },
    addEventListener(type, fn) {
      (this.listeners[type] ||= []).push(fn);
    },
    // Un vrai querySelector renvoie toujours le même nœud : on le mémorise,
    // sinon les assertions liraient un nœud différent de celui écrit par la page.
    querySelector(sel) {
      this._q ||= {};
      return (this._q[sel] ||= makeNode('code'));
    },
    get textContent() {
      if (this._text) return this._text;
      return this.children.map((c) => c.textContent ?? '').join('');
    },
    set textContent(v) {
      this._text = String(v);
      this.children = [];
    },
    set innerHTML(v) {
      this._html = v;
    },
    get innerHTML() {
      return this._html ?? '';
    }
  };
  return node;
}

function makeDocument(ids) {
  const registry = {};
  for (const id of ids) registry[id] = makeNode();

  return {
    registry,
    createElement: (tag) => makeNode(tag),
    createDocumentFragment: () => makeNode('fragment'),
    getElementById: (id) => registry[id] ?? (registry[id] = makeNode()),
    querySelectorAll: () => [],
    querySelector: () => makeNode()
  };
}

// --- Utilitaires -----------------------------------------------------------
function extractInlineScript(html) {
  const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  if (blocks.length !== 1) throw new Error(`attendu 1 script inline, trouvé ${blocks.length}`);
  return blocks[0];
}

function collectText(node, depth = 0) {
  if (node == null) return '';
  if (depth > 8) return '';
  if (typeof node === 'string') return node;
  if (node.children?.length) return node.children.map((c) => collectText(c, depth + 1)).join(' | ');
  return node.textContent ?? '';
}

let failures = 0;
function check(label, condition, detail) {
  if (condition) {
    console.log(`  ok   ${label}`);
  } else {
    failures++;
    console.log(`  FAIL ${label}${detail ? ' — ' + detail : ''}`);
  }
}

// --- 1. Page niveaux -------------------------------------------------------
function testLevels() {
  console.log('\nlevels.html');
  const html = fs.readFileSync(path.join(ROOT, 'site', 'levels.html'), 'utf8');
  const code = extractInlineScript(html);

  const doc = makeDocument(['cooldown', 'cooldown-value', 'tiers', 'tier-table', 'output', 'chart']);
  doc.getElementById('cooldown').value = '60';

  const ctx = {
    window: {},
    document: doc,
    console: { assert: () => {}, log: () => {}, error: () => {} },
    navigator: { clipboard: { writeText: async () => {} } },
    setTimeout: () => 0,
    Intl,
    Number,
    Math,
    String,
    JSON,
    Array,
    Object
  };
  ctx.window.document = doc;

  vm.createContext(ctx);
  vm.runInContext(code, ctx, { filename: 'levels.html' });

  const table = doc.getElementById('tier-table');
  const rows = table.children;
  check('trois paliers par défaut', rows.length === 3, `${rows.length} lignes`);

  // Chaque ligne : [niveau, xp, messages, durée, rôle]
  // Intl en fr-FR groupe les milliers avec une espace fine insécable (U+202F).
  const cellsOf = (row) =>
    row.children.map((c) => c.textContent.replace(/[  ]/g, ' ').trim());
  const first = cellsOf(rows[0]);
  const second = cellsOf(rows[1]);
  const third = cellsOf(rows[2]);

  // 50*(n-1)^2 : niveau 5 = 800, 10 = 4050, 20 = 18050
  check('niveau 5 → 800 XP', first[1] === '800', first[1]);
  check('niveau 10 → 4 050 XP', second[1] === '4 050', second[1]);
  check('niveau 20 → 18 050 XP', third[1] === '18 050', third[1]);

  // messages = ceil(xp / 7)
  check('niveau 5 → 115 messages', first[2] === '115', first[2]);
  check('niveau 20 → 2 579 messages', third[2] === '2 579', third[2]);

  // durée = messages × 60 s
  check('niveau 5 → 1 h 55 min', first[3] === '1 h 55 min', first[3]);

  const config = doc.getElementById('output').querySelector('code').textContent;
  check('config contient levelingCooldownMs: 60000', config.includes('levelingCooldownMs: 60000'), config);
  check('config contient les trois paliers', (config.match(/level:\s*\d+/g) || []).length === 3, config);
  check('config signale les rôles manquants', config.includes('<ID_DU_ROLE>'));

  // Changer la fenêtre de refroidissement doit changer la durée.
  const slider = doc.getElementById('cooldown');
  slider.value = '120';
  slider.listeners.input[0]();
  const after = cellsOf(doc.getElementById('tier-table').children[0]);
  check('refroidissement 120 s → 3 h 50 min', after[3] === '3 h 50 min', after[3]);
  check(
    'config reflète 120000 ms',
    doc.getElementById('output').querySelector('code').textContent.includes('levelingCooldownMs: 120000')
  );

  // Le graphique doit produire une polyline de 100 points.
  const chart = doc.getElementById('chart');
  const polyline = (chart.html || '').match(/<polyline points="([^"]+)"/);
  check('courbe tracée', Boolean(polyline));
  if (polyline) {
    const count = polyline[1].trim().split(/\s+/).length;
    check('courbe = 100 points (niveaux 1-100)', count === 100, String(count));
  }
}

// --- 2. Page journaux ------------------------------------------------------
function testLogs() {
  console.log('\nlogs.html');

  // Charge l'export réel généré par build-logs.js.
  const dataCode = fs.readFileSync(path.join(ROOT, 'site', 'logs-data.js'), 'utf8');
  const dataCtx = { window: {} };
  vm.createContext(dataCtx);
  vm.runInContext(dataCode, dataCtx);
  const payload = dataCtx.window.NEBULA_LOGS;

  check('export non vide', payload.totalLines > 0, String(payload.totalLines));
  check(
    'totalLines = nombre réel d\'entrées',
    payload.totalLines === payload.entries.length,
    `${payload.totalLines} vs ${payload.entries.length}`
  );
  check(
    'somme des niveaux = total',
    Object.values(payload.counts).reduce((a, b) => a + b, 0) === payload.totalLines
  );

  const html = fs.readFileSync(path.join(ROOT, 'site', 'logs.html'), 'utf8');
  const code = extractInlineScript(html);

  const doc = makeDocument(['logs', 'count', 'search', 'generated', 'stat-total', 'stat-errors', 'stat-span', 'copy']);

  // Les boutons de niveau sont récupérés via querySelectorAll.
  const levelButtons = ['ALL', 'INFO', 'WARN', 'ERROR'].map((level) => {
    const btn = makeNode('button');
    btn.dataset.level = level;
    btn.setAttribute('aria-pressed', 'false');
    return btn;
  });
  doc.querySelectorAll = (sel) => (sel.includes('data-level') ? levelButtons : []);

  const ctx = {
    window: { NEBULA_LOGS: payload },
    document: doc,
    console,
    navigator: { clipboard: { writeText: async () => {} } },
    setTimeout: () => 0,
    Date,
    Intl,
    Number,
    Math,
    String,
    Array,
    Object,
    Set,
    JSON
  };
  ctx.window.document = doc;
  vm.createContext(ctx);
  vm.runInContext(code, ctx, { filename: 'logs.html' });

  const list = doc.getElementById('logs');
  check('une ligne par entrée', list.children.length === payload.entries.length, String(list.children.length));
  check('compteur initial = tout', doc.getElementById('count').textContent === `${payload.totalLines} / ${payload.totalLines} lignes`, doc.getElementById('count').textContent);
  check('stat erreurs = counts.ERROR', doc.getElementById('stat-errors').textContent === String(payload.counts.ERROR || 0), doc.getElementById('stat-errors').textContent);

  // Filtre par niveau : seules les lignes ERROR restent visibles.
  const errorBtn = levelButtons.find((b) => b.dataset.level === 'ERROR');
  errorBtn.listeners.click[0]();
  const visible = list.children.filter((row) => !row.hidden).length;
  check('filtre ERROR ne montre que les erreurs', visible === payload.counts.ERROR, `${visible} vs ${payload.counts.ERROR}`);
  check(
    'les lignes visibles sont bien de niveau ERROR',
    list.children.filter((r) => !r.hidden).every((r) => r.dataset.level === 'ERROR')
  );

  // Recherche texte : "Commande chargée" doit exister dans l'export réel.
  levelButtons.find((b) => b.dataset.level === 'ALL').listeners.click[0]();
  const search = doc.getElementById('search');
  search.value = 'commande chargée';
  search.listeners.input[0]();
  const matched = list.children.filter((r) => !r.hidden).length;
  check('recherche « commande chargée » renvoie des lignes', matched > 0, String(matched));
  check('recherche restreint le résultat', matched < payload.totalLines, `${matched}/${payload.totalLines}`);
}

testLevels();
testLogs();

console.log(failures ? `\n${failures} échec(s)` : '\nTout est vert');
process.exit(failures ? 1 : 0);
