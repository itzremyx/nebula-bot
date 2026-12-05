// Harnais de test : exécute les scripts réels de site/*.html dans un DOM minimal.
// Sert uniquement à vérifier que la page calcule ce qu'elle prétend calculer.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const PAGES = ['index', 'terms', 'privacy', 'logs', 'levels', 'modules', 'account'];

const { buildLogPayload, renderLogScript } = require('../src/utils/logparse');

/**
 * Journal d'exemple pour la page logs. Il doit contenir les motifs que le test
 * cherche (une ligne « Commande chargée », au moins une ERROR, un identifiant
 * Discord à caviarder) : `logs/bot.log` n'étant pas versionné, un checkout
 * neuf n'a rien d'autre à se mettre sous la dent.
 */
function fixtureLog() {
  const line = (time, level, message) => `[${time}] [${level}] ${message}`;
  return [
    line('2026-01-01T10:00:00.000Z', 'INFO', 'Démarrage du bot'),
    line('2026-01-01T10:00:01.000Z', 'INFO', 'Commande chargée : ban'),
    line('2026-01-01T10:00:02.000Z', 'INFO', 'Commande chargée : kick'),
    line('2026-01-01T10:00:03.000Z', 'INFO', 'Commande chargée : rank'),
    line('2026-01-01T10:00:04.000Z', 'WARN', 'Salon introuvable 1575168504515137602'),
    line('2026-01-01T10:00:05.000Z', 'ERROR', 'Échec de l’envoi du journal'),
    line('2026-01-01T10:00:06.000Z', 'ERROR', 'Liaison refusée pour 111222333444555666'),
    line('2026-01-01T10:00:07.000Z', 'INFO', 'Prêt : connecté en tant que Nebula')
  ].join('\n') + '\n';
}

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
    // Les formulaires de site/account.html remettent les champs à zéro après
    // un envoi réussi.
    reset() {
      this.resetCount = (this.resetCount || 0) + 1;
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

function makeDocument(ids, allSelector = []) {
  const registry = {};
  for (const id of ids) registry[id] = makeNode();

  return {
    registry,
    createElement: (tag) => makeNode(tag),
    createDocumentFragment: () => makeNode('fragment'),
    getElementById: (id) => registry[id] ?? (registry[id] = makeNode()),
    querySelectorAll: (selector) => allSelector.filter((node) => node._selector === selector),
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

// Classes d'un élément repéré par son id, dans l'ordre où elles sont écrites.
// Un test sur la chaîne d'attribut complète casserait au moindre réordonnancement.
function classOfId(html, id) {
  const tag = html.match(new RegExp(`<[^>]*\\bid="${id}"[^>]*>`));
  if (!tag) return null;
  const cls = tag[0].match(/class="([^"]*)"/);
  return cls ? cls[1].trim().split(/\s+/).filter(Boolean) : [];
}

// --- 0. Page accueil -------------------------------------------------------
// Les trois chiffres du dossier portent la lanterne : la couleur donne du
// relief à des valeurs qui n'ont pas d'état. Elle ne remplace rien : le
// chiffre reste la seule information, et la page fonctionne sans CSS.
function testIndex() {
  console.log('\nindex.html');
  const html = fs.readFileSync(path.join(ROOT, 'site', 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'site', 'style.css'), 'utf8');

  const stats = [...html.matchAll(/class="([^"]*)"/g)]
    .map((m) => m[1].split(/\s+/))
    .filter((c) => c.includes('stat__value') && c.includes('stat__value--accent'));
  check('les trois chiffres portent leur classe', stats.length === 3, String(stats.length));
  check('la classe a une règle dans la feuille', /\.stat__value--accent\s*\{/.test(css));

  // Le nom du dossier reste visible sans couleur : la teinte ne remplace
  // jamais le texte.
  check('chaque chiffre garde son libellé', (html.match(/class="stat__label"/g) || []).length === 3);

  // Le filet devant les titres de section : même couleur de structure, posé
  // par la feuille et pas par le balisage.
  check('filet devant les titres de section', /h2:not\(\[class\]\)::before\s*\{[^}]*background:\s*var\(--lantern\)/.test(css));

  // Le favicon et l'étiquette du menu valent pour les sept pages : c'est un
  // oubli par page, pas une décision de mise en page.
  for (const page of PAGES) {
    const pageHtml = fs.readFileSync(path.join(ROOT, 'site', `${page}.html`), 'utf8');
    check(`${page} : favicon référencé`,
      /<link rel="icon" href="favicon\.svg" type="image\/svg\+xml">/.test(pageHtml));
    check(`${page} : menu étiqueté et traduit`,
      /<nav class="nav" aria-label="Main navigation" data-i18n-attr="aria-label:nav\.label">/.test(pageHtml));
  }

  check('favicon dessiné', fs.existsSync(path.join(ROOT, 'site', 'favicon.svg')));

  testColorFallbacks(css);
}

// --- 0 ter. Couleur : repli avant color-mix() -----------------------------
// Toute teinte calculée est précédée de la même valeur écrite à la main : un
// navigateur qui ignore color-mix() garde alors une couleur, au lieu de perdre
// la déclaration entière et de retomber sur le fond de la page.
function testColorFallbacks(css) {
  console.log('\ncouleur');

  // Les commentaires citent la fonction : ils ne comptent pas comme des
  // déclarations, sinon le test se piège lui-même.
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

  const mixes = [];
  const missing = [];
  // Les règles d'un seul niveau suffisent : aucun color-mix() n'est imbriqué
  // dans un @media de la feuille.
  for (const rule of bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const seen = new Set();
    for (const raw of rule[2].split(';')) {
      const decl = raw.trim().replace(/\s+/g, ' ');
      if (!decl) continue;
      const prop = decl.split(':')[0].trim();
      if (decl.includes('color-mix(')) {
        mixes.push(decl);
        if (!seen.has(prop)) missing.push(`${rule[1].trim()} → ${decl}`);
      }
      seen.add(prop);
    }
  }

  check('des teintes calculées sont posées', mixes.length >= 8, String(mixes.length));
  check('chaque color-mix() a son repli écrit avant', missing.length === 0,
    missing.slice(0, 3).join(' | '));

  check('les replis portent une couleur opaque', missing.length === 0,
    missing.slice(0, 3).join(' | '));

  testTintContrast(bare);
}

// Chaque règle qui pose une teinte derrière du texte est déclarée ici avec la
// couleur de ce texte et la surface de départ. Une teinte ajoutée dans la
// feuille sans entrée dans cette table ferait échouer la couverture : c'est le
// rappel de vérifier le contraste du nouveau couple.
const TINTED_RULES = [
  { selector: '.nav', text: '--text-3', surface: '--bg' },
  { selector: '.nav__link:hover', text: '--text', surface: '--bg' },
  { selector: '.page-head', text: '--text-3', surface: '--bg' },
  { selector: '.grid--3 .card', text: '--text-3', surface: '--surface' },
  { selector: 'th', text: '--text-3', surface: '--surface-2' },
  { selector: 'tbody tr:hover td', text: '--text-2', surface: '--surface' },
  { selector: '.tag--ok', text: '--ok', surface: '--surface' },
  { selector: '.tag--warn', text: '--warn', surface: '--surface' },
  { selector: '.tag--err', text: '--err', surface: '--surface' },
  { selector: '.note', text: '--text-2', surface: '--surface' },
  { selector: '.link-row:hover', text: '--text', surface: '--surface' },
  { selector: ".log-row[data-level='WARN']", text: '--text-2', surface: '--surface' },
  { selector: ".log-row[data-level='ERROR']", text: '--text-2', surface: '--surface' },
  { selector: ".log-row[data-level='WARN']:hover", text: '--text-2', surface: '--surface' },
  { selector: ".log-row[data-level='ERROR']:hover", text: '--text-2', surface: '--surface' },
  // --accent n'existe que dans un .module-group : la teinte se résout en quatre
  // valeurs et on retient la plus faible une fois composée.
  { selector: '.module-group', text: '--text-3', surface: '--surface', tint: '--accent' }
];

// Teintes purement décoratives : filets et lueurs sans texte posé dessus.
const DECORATIVE_RULES = ['.page-head::before'];

function testTintContrast(css) {
  const palette = {};
  const root = css.match(/:root\s*\{([\s\S]*?)\}/);
  for (const decl of (root?.[1] || '').split(';')) {
    const m = decl.match(/(--[\w-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*$/);
    if (m) palette[m[1]] = m[2];
  }
  check('palette lue dans :root', Object.keys(palette).length >= 12, String(Object.keys(palette).length));

  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const lum = (c) => {
    const [r, g, b] = c.map((v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)];
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  const over = (fg, alpha, bg) => fg.map((c, i) => c * alpha + bg[i] * (1 - alpha));

  // Un même sélecteur revient dans les @media (`.nav` passe en colonne sur
  // mobile) : on garde toutes ses déclarations, sinon la dernière rencontrée
  // masque la règle de base et la teinte disparaît de la lecture.
  const rules = new Map();
  for (const rule of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = rule[1].trim().replace(/\s+/g, ' ');
    rules.set(selector, `${rules.get(selector) || ''}${rule[2]}`);
  }

  // Toute règle qui éclaircit un fond doit être déclarée : ni oubli, ni doublon.
  const declares = new Set([...TINTED_RULES.map((r) => r.selector), ...DECORATIVE_RULES]);
  const tinted = [...rules]
    .filter(([, body]) => /background/.test(body) && /color-mix\([^)]*transparent \d+%/.test(body))
    .map(([selector]) => selector);
  const undeclared = tinted.filter((selector) => !declares.has(selector));
  check('chaque teinte de fond est vérifiée', undeclared.length === 0, undeclared.join(' | '));

  const tooLow = [];
  let checked = 0;
  for (const entry of TINTED_RULES) {
    const body = rules.get(entry.selector);
    if (!body) {
      tooLow.push(`${entry.selector} introuvable`);
      continue;
    }
    const text = palette[entry.text];
    const surface = palette[entry.surface];
    if (!text || !surface) {
      tooLow.push(`${entry.selector} : ${entry.text}/${entry.surface} absent de :root`);
      continue;
    }

    // Une teinte peut être écrite dans le fond ou rangée dans une propriété
    // intermédiaire que le fond rappelle (`--accent-soft`).
    const local = new Map();
    const mixesIn = (text_) => [...text_.matchAll(/color-mix\(\s*in srgb,\s*var\((--[\w-]+)\),\s*transparent (\d+)%/g)]
      .map((m) => ({ name: m[1], alpha: 1 - Number(m[2]) / 100 }));
    for (const decl of body.split(';')) {
      const m = decl.match(/^\s*(--[\w-]+)\s*:(.*)$/s);
      if (m && mixesIn(m[2]).length) local.set(m[1], mixesIn(m[2]));
    }

    // Seules les déclarations de fond comptent : un filet de bordure ne porte
    // pas de texte, il n'a pas à passer 4,5:1.
    const tints = [];
    for (const decl of body.split(';')) {
      const m = decl.match(/^\s*background(?:-image)?\s*:(.*)$/s);
      if (!m) continue;
      tints.push(...mixesIn(m[1]));
      for (const ref of m[1].matchAll(/var\((--[\w-]+)\)/g)) {
        if (local.has(ref[1])) tints.push(...local.get(ref[1]));
      }
    }
    if (tints.length === 0) {
      tooLow.push(`${entry.selector} : aucun fond teinté`);
      continue;
    }

    // --accent est posé quatre fois : on teste la pire des quatre teintes.
    const accents = [...css.matchAll(/--accent:\s*var\((--[\w-]+)\)/g)].map((m) => palette[m[1]]).filter(Boolean);

    for (const tint of tints) {
      const backgrounds = tint.name === '--accent' && accents.length ? accents : [palette[tint.name]];
      if (!backgrounds[0]) {
        tooLow.push(`${tint.name} non résolu`);
        continue;
      }
      let worst = Infinity;
      for (const hex of backgrounds) {
        checked += 1;
        worst = Math.min(worst, ratio(rgb(text), over(rgb(hex), tint.alpha, rgb(surface))));
      }
      if (worst < 4.5) tooLow.push(`${entry.selector} : ${entry.text} sur ${tint.name} = ${worst.toFixed(2)}`);
    }
  }
  check('chaque teinte laisse son texte à 4,5:1', tooLow.length === 0, tooLow.join(' | '));
  check('assez de couples vérifiés', checked >= TINTED_RULES.length, String(checked));

  // Le bouton s'éclaircit au survol : son texte sombre doit rester lisible.
  const btn = rules.get('.btn:hover') || '';
  const lift = btn.match(/color-mix\(\s*in srgb,\s*var\((--[\w-]+)\),\s*white (\d+)%/);
  check('le survol du bouton est calculé', Boolean(lift), btn.slice(0, 60));
  if (lift) {
    const lit = over(rgb(palette[lift[1]]), Number(lift[2]) / 100, [255, 255, 255]);
    const r = ratio(rgb(palette['--bg']), lit);
    check('texte du bouton au survol', r >= 4.5, r.toFixed(2));
  }
}

// --- 0 bis. Dictionnaires --------------------------------------------------
// Les pages ne chargent jamais `lang/*.js` dans ce harnais : une virgule de
// trop dans un dictionnaire laissait tout le site en anglais sans que rien ne
// bronche. On exécute donc les deux fichiers pour ce qu'ils sont — du code.
function testI18n() {
  console.log('\ni18n');

  const dicts = {};
  for (const lang of ['en', 'fr']) {
    const file = path.join(ROOT, 'site', 'lang', `${lang}.js`);
    const ctx = { window: {} };
    ctx.self = ctx.window;
    vm.createContext(ctx);
    try {
      vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: `lang/${lang}.js` });
    } catch (error) {
      check(`${lang}.js se charge`, false, error.message);
      continue;
    }
    check(`${lang}.js se charge`, true);
    dicts[lang] = ctx.window.NEBULA_MESSAGES?.[lang] || {};
  }

  const en = Object.keys(dicts.en || {});
  const fr = Object.keys(dicts.fr || {});
  check('dictionnaire anglais non vide', en.length > 400, String(en.length));
  check('autant de clés des deux côtés', en.length === fr.length, `${en.length} vs ${fr.length}`);
  check('aucune clé anglaise absente du français',
    en.filter((k) => !fr.includes(k)).join(', ') === '');
  check('aucune clé française en trop',
    fr.filter((k) => !en.includes(k)).join(', ') === '');

  // Toute clé citée par une page doit exister : un attribut `data-i18n` orphelin
  // afficherait la clé brute au visiteur.
  const used = new Set();
  for (const page of PAGES) {
    const html = fs.readFileSync(path.join(ROOT, 'site', `${page}.html`), 'utf8');
    for (const m of html.matchAll(/data-i18n(?:-html|-title)?="([^"]+)"/g)) used.add(m[1]);
    for (const m of html.matchAll(/data-i18n-attr="([^"]+)"/g)) {
      for (const pair of m[1].split(';')) {
        const key = pair.split(':')[1];
        if (key) used.add(key.trim());
      }
    }
    for (const m of html.matchAll(/\bt\('([A-Za-z][\w.]*)'/g)) {
      // Une clé terminée par un point est assemblée à l'exécution
      // (`'account.doc.' + key`) : le préfixe seul n'existe pas.
      if (!m[1].endsWith('.')) used.add(m[1]);
    }
  }

  const missing = [...used].filter((key) => !(key in (dicts.en || {}))).sort();
  check('chaque clé utilisée existe en anglais', missing.length === 0, missing.slice(0, 8).join(', '));
  const missingFr = [...used].filter((key) => !(key in (dicts.fr || {}))).sort();
  check('chaque clé utilisée existe en français', missingFr.length === 0, missingFr.slice(0, 8).join(', '));
}

// --- 1. Page niveaux -------------------------------------------------------
async function testLevels() {
  console.log('\nlevels.html');
  const html = fs.readFileSync(path.join(ROOT, 'site', 'levels.html'), 'utf8');
  const code = extractInlineScript(html);

  check('plus de bloc à copier', !/copy-config|id="output"/.test(html));
  check(
    'dictionnaires chargés avant le script inline',
    html.indexOf('lang/en.js') < html.indexOf('<script>\n(function () {')
  );

  const doc = makeDocument([
    'cooldown', 'cooldown-value', 'tiers', 'tier-table', 'chart',
    'save', 'save-status', 'save-mode', 'add-tier', 'reset'
  ]);
  doc.getElementById('cooldown').value = '60';

  const ctx = {
    window: {},
    document: doc,
    console: { assert: () => {}, log: () => {}, error: () => {} },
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

  // Ouverte depuis le disque, la page ne peut pas écrire : bouton inerte.
  check('enregistrement désactivé hors du site', doc.getElementById('save').disabled === true);
  check(
    'API indisponible hors ligne',
    doc.getElementById('save-mode').textContent === 'API unavailable',
    doc.getElementById('save-mode').textContent
  );

  const table = doc.getElementById('tier-table');
  const rows = table.children;
  check('trois paliers par défaut', rows.length === 3, `${rows.length} lignes`);

  // Chaque ligne : [niveau, xp, messages, durée, rôle]
  const cellsOf = (row) =>
    row.children.map((c) => c.textContent.replace(/[\u202f\u00a0]/g, ' ').trim());
  const first = cellsOf(rows[0]);
  const second = cellsOf(rows[1]);
  const third = cellsOf(rows[2]);

  // 25*(n-1)^2 : niveau 5 = 400, 10 = 2025, 20 = 9025
  check('niveau 5 → 400 XP', first[1] === '400', first[1]);
  check('niveau 10 → 2 025 XP', second[1] === '2,025', second[1]);
  check('niveau 20 → 9 025 XP', third[1] === '9,025', third[1]);

  // messages = ceil(xp / 20)
  check('niveau 5 → 20 messages', first[2] === '20', first[2]);
  check('niveau 20 → 452 messages', third[2] === '452', third[2]);

  // durée = messages × 60 s
  check('niveau 5 → 20 min', first[3] === '20 min', first[3]);

  // Changer la fenêtre de refroidissement doit changer la durée.
  const slider = doc.getElementById('cooldown');
  slider.value = '120';
  slider.listeners.input[0]();
  const after = cellsOf(doc.getElementById('tier-table').children[0]);
  check('refroidissement 120 s → 40 min', after[3] === '40 min', after[3]);

  // Le graphique doit produire une polyline de 100 points.
  const chart = doc.getElementById('chart');
  const polyline = (chart.html || '').match(/<polyline points="([^"]+)"/);
  check('courbe tracée', Boolean(polyline));
  if (polyline) {
    const count = polyline[1].trim().split(/\s+/).length;
    check('courbe = 100 points (niveaux 1-100)', count === 100, String(count));
  }

  // --- Enregistrement direct, servi par le bot -----------------------------
  const calls = [];
  const payload = {
    cooldownMs: 90000,
    roles: [{ level: 10, roleId: '123456789012345678' }],
    canWrite: true,
    user: 'swann',
    guildId: '1'
  };

  const liveDoc = makeDocument([
    'cooldown', 'cooldown-value', 'tiers', 'tier-table', 'chart',
    'save', 'save-status', 'save-mode', 'add-tier', 'reset'
  ]);
  liveDoc.getElementById('cooldown').value = '60';

  function fetchStub(url, options) {
    calls.push({ url, options: options || {} });
    return Promise.resolve({
      ok: true,
      status: 200,
      json: async () => (calls.length === 1 ? payload : { ...payload, cooldownMs: 120000 })
    });
  }

  const liveCtx = {
    window: { location: { protocol: 'https:', search: '' } },
    document: liveDoc,
    console: { assert: () => {}, log: () => {}, error: () => {} },
    setTimeout: () => 0,
    fetch: fetchStub,
    Intl,
    Number,
    Math,
    String,
    JSON,
    Array,
    Object
  };
  liveCtx.window.fetch = fetchStub;
  liveCtx.window.document = liveDoc;

  vm.createContext(liveCtx);
  vm.runInContext(code, liveCtx, { filename: 'levels.html#live' });
  await new Promise((resolve) => setImmediate(resolve));

  check('GET /api/levels au chargement', calls[0]?.url === '/api/levels', calls[0]?.url);
  check(
    'session envoyée avec le cookie',
    calls[0]?.options.credentials === 'same-origin',
    String(calls[0]?.options.credentials)
  );
  check(
    'aucun jeton dans l’en-tête',
    !Object.keys(calls[0]?.options.headers || {}).some((h) => /authorization/i.test(h))
  );
  check(
    'réglages serveur appliqués',
    cellsOf(liveDoc.getElementById('tier-table').children[0])[0] === '10'
  );
  check('bouton actif pour un compte staff', liveDoc.getElementById('save').disabled === false);
  check(
    'mode affiche le compte',
    liveDoc.getElementById('save-mode').textContent === 'signed in as swann',
    liveDoc.getElementById('save-mode').textContent
  );

  // L'utilisateur change la fenêtre avant d'enregistrer : le corps doit
  // refléter l'état courant de la page, pas celui du chargement.
  const liveSlider = liveDoc.getElementById('cooldown');
  liveSlider.value = '120';
  liveSlider.listeners.input[0]();

  await liveDoc.getElementById('save').listeners.click[0]();
  await new Promise((resolve) => setImmediate(resolve));

  const post = calls[1];
  check('POST /api/levels', post?.options.method === 'POST', String(post?.options.method));
  check('POST porte aussi la session', post?.options.credentials === 'same-origin');

  const body = JSON.parse(post?.options.body || '{}');
  check('corps : cooldown en ms', body.cooldownMs === 120000, String(body.cooldownMs));
  check('corps : un palier', body.roles?.length === 1, String(body.roles?.length));
  check('corps : rôle conservé', body.roles?.[0]?.roleId === '123456789012345678');
  check('enregistrement confirmé', liveDoc.getElementById('save-status').textContent === 'Saved',
    liveDoc.getElementById('save-status').textContent);
}

// --- 2. Page journaux ------------------------------------------------------
function testLogs() {
  console.log('\nlogs.html');

  // `site/logs-data.js` est un export figé, gitignoré : la CI ne l'a pas. On
  // fabrique la même chose depuis un journal d'exemple, avec le vrai analyseur
  // et le vrai rendu, pour tester le format réellement produit par build-logs.js.
  const dataCode = renderLogScript(buildLogPayload(fixtureLog(), { source: 'logs/bot.log' }));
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
  // Le harnais ne charge pas les dictionnaires : la page retombe sur ses
  // libellés anglais par défaut.
  check('compteur initial = tout', doc.getElementById('count').textContent === `${payload.totalLines} / ${payload.totalLines} lines`, doc.getElementById('count').textContent);
  check('stat erreurs = counts.ERROR', doc.getElementById('stat-errors').textContent === String(payload.counts.ERROR || 0), doc.getElementById('stat-errors').textContent);

  // Le total et l'étendue portent la lanterne dans le balisage : la couleur ne
  // dépend pas du script, la page reste correcte sans lui.
  for (const id of ['stat-total', 'stat-span']) {
    check(`${id} en lanterne`, (classOfId(html, id) || []).includes('stat__value--accent'),
      String(classOfId(html, id)));
  }

  // La couleur du compte suit le niveau : rouge s'il y a des erreurs, vert sinon.
  check('couleur du compte d’erreurs',
    doc.getElementById('stat-errors').className.includes(payload.counts.ERROR > 0 ? 'stat__value--err' : 'stat__value--ok'),
    doc.getElementById('stat-errors').className);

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

  return testLogsLive(payload);
}

// Servie par le bot : la purge n'apparaît que si le serveur l'autorise.
async function testLogsLive(payload) {
  const html = fs.readFileSync(path.join(ROOT, 'site', 'logs.html'), 'utf8');
  const code = extractInlineScript(html);

  const calls = [];
  function fetchStub(url, options) {
    calls.push({ url, options: options || {} });
    if (url === '/api/logs/clear') {
      return Promise.resolve({ ok: true, status: 200, json: async () => ({ ok: true, cleared: true }) });
    }
    return Promise.resolve({ ok: true, status: 200, json: async () => ({ ...payload, canClear: true }) });
  }

  const doc = makeDocument([
    'logs', 'count', 'search', 'generated', 'stat-total', 'stat-errors', 'stat-span',
    'copy', 'refresh', 'clear', 'clear-status'
  ]);
  doc.querySelectorAll = () => [];

  const ctx = {
    window: { location: { protocol: 'https:' } },
    document: doc,
    console: { assert: () => {}, log: () => {}, error: () => {} },
    fetch: fetchStub,
    navigator: { clipboard: { writeText: async () => {} } },
    setTimeout: () => 0,
    setInterval: () => 0,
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
  ctx.window.fetch = fetchStub;
  ctx.window.document = doc;

  vm.createContext(ctx);
  vm.runInContext(code, ctx, { filename: 'logs.html#live' });
  for (let i = 0; i < 3; i += 1) await new Promise((resolve) => setImmediate(resolve));

  const clearBtn = doc.getElementById('clear');
  check('journal lu en direct', calls[0]?.url === '/api/logs', calls[0]?.url);
  check('bouton de purge visible pour un propriétaire', clearBtn.hidden === false);

  await clearBtn.listeners.click[0]();
  for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setImmediate(resolve));

  const purge = calls.find((c) => c.url === '/api/logs/clear');
  check('purge : POST /api/logs/clear', purge?.options.method === 'POST', String(purge?.url));
  check('purge : session envoyée', purge?.options.credentials === 'same-origin', String(purge?.options.credentials));
  check('purge : relu après coup', calls.filter((c) => c.url === '/api/logs').length === 2,
    String(calls.filter((c) => c.url === '/api/logs').length));
  check('purge confirmée', doc.getElementById('clear-status').textContent === 'Logs cleared',
    doc.getElementById('clear-status').textContent);
}

// --- 3. Page modules -------------------------------------------------------
async function testModules() {
  console.log('\nmodules.html');
  const html = fs.readFileSync(path.join(ROOT, 'site', 'modules.html'), 'utf8');
  const code = extractInlineScript(html);

  check('lien vers la page compte', /href="account\.html"/.test(html));
  check('dictionnaires avant le script inline', html.indexOf('lang/en.js') < html.indexOf('<script>\n(function () {'));

  const state = {
    guildId: '1',
    groups: [
      {
        id: 'progression',
        label: 'Progression',
        fields: [
          {
            key: 'xp_message_min', label: 'XP par message', type: 'number', unit: 'XP',
            min: 1, max: 100, step: 1, hint: '', value: 15, default: 15
          },
          {
            key: 'voice_enabled', label: 'XP vocal', type: 'bool',
            min: null, max: null, step: null, hint: 'Compte le temps passé en vocal.', value: true, default: true
          }
        ]
      },
      {
        id: 'accueil',
        label: 'Salons et accueil',
        fields: [
          {
            key: 'welcome_channel_id', label: 'Salon de bienvenue', type: 'channel', unit: null,
            min: null, max: null, step: null, hint: 'Salon des nouveaux membres.', value: '', default: ''
          }
        ]
      }
    ],
    canWrite: true,
    user: 'swann'
  };

  const calls = [];
  const session = {
    authenticated: true,
    user: { userId: '42', username: 'swann' },
    guilds: [{ guildId: '1', name: 'Nebula' }],
    guildId: '1',
    consent: null
  };

  function fetchStub(url, options) {
    calls.push({ url, options: options || {} });
    if (url === '/api/session') {
      return Promise.resolve({ ok: true, status: 200, json: async () => session });
    }
    return Promise.resolve({ ok: true, status: 200, json: async () => state });
  }

  const doc = makeDocument(['groups', 'guild', 'user', 'mode', 'status', 'save', 'reload']);
  const ctx = {
    window: { location: { protocol: 'https:' } },
    document: doc,
    console: { assert: () => {}, log: () => {}, error: () => {} },
    setTimeout: () => 0,
    fetch: fetchStub,
    Intl,
    Number,
    Math,
    String,
    JSON,
    Array,
    Object,
    Boolean
  };
  ctx.window.fetch = fetchStub;
  ctx.window.document = doc;

  vm.createContext(ctx);
  vm.runInContext(code, ctx, { filename: 'modules.html' });
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));

  check('session lue au chargement', calls[0]?.url === '/api/session', calls[0]?.url);
  check('session envoyée avec le cookie', calls[0]?.options.credentials === 'same-origin');
  check('modules lus pour le serveur actif', calls[1]?.url === '/api/modules?guild=1', calls[1]?.url);
  check('aucun jeton dans l’en-tête',
    !Object.keys(calls[1]?.options.headers || {}).some((h) => /authorization/i.test(h)));

  const groups = doc.getElementById('groups').children;
  check('un bloc par groupe', groups.length === 2, String(groups.length));

  // Chaque bloc porte son identifiant de groupe : c'est lui qui déclenche le
  // filet coloré défini dans style.css. Sans l'attribut, tout redevient gris.
  check('le groupe déclare son identifiant', groups[0].getAttribute('data-group') === 'progression',
    String(groups[0].getAttribute('data-group')));
  check('le second groupe aussi', groups[1].getAttribute('data-group') === 'accueil',
    String(groups[1].getAttribute('data-group')));
  check('le bloc reçoit sa classe d’accent', /module-group/.test(groups[0].className),
    String(groups[0].className));

  // Une teinte par groupe dans la feuille, et pas seulement pour ceux qui sont
  // rendus ici : les quatre modules du bot ont la leur.
  const css = fs.readFileSync(path.join(ROOT, 'site', 'style.css'), 'utf8');
  for (const id of ['progression', 'vocal', 'suggestions', 'accueil']) {
    check(`accent css pour ${id}`, new RegExp(`\\.module-group\\[data-group='${id}'\\]`).test(css));
  }

  const first = groups[0].children;
  check('le groupe porte ses champs', first.length === 3, String(first.length));

  // Chaque champ : [texte, contrôle]. Le contrôle du nombre est un input.
  const numberInput = first[1].children[1].children[0];
  check('valeur du nombre rendue', numberInput.value === '15', numberInput.value);
  check('unités affichées', first[1].children[1].children[1].textContent === 'XP');

  const checkbox = first[2].children[1].children[0];
  check('interrupteur coché', checkbox.checked === true);
  check('type de l’interrupteur', checkbox.type === 'checkbox');

  const channelInput = groups[1].children[1].children[1].children[0];
  check('salon vide rendu vide', channelInput.value === '');
  check('bouton actif pour le staff', doc.getElementById('save').disabled === false);
  check('mode = session staff', doc.getElementById('mode').textContent === 'staff session',
    doc.getElementById('mode').textContent);

  // L'utilisateur change une valeur : le corps doit refléter l'état courant.
  numberInput.value = '22';
  checkbox.checked = false;
  channelInput.value = '123456789012345678';

  await doc.getElementById('save').listeners.click[0]();
  await new Promise((resolve) => setImmediate(resolve));

  const post = calls[2];
  check('POST /api/modules', post?.options.method === 'POST', String(post?.options.method));
  check('POST porte aussi la session', post?.options.credentials === 'same-origin');

  const body = JSON.parse(post?.options.body || '{}');
  check('corps : nombre modifié', body.xp_message_min === 22, String(body.xp_message_min));
  check('corps : interrupteur modifié', body.voice_enabled === false, String(body.voice_enabled));
  check('corps : salon modifié', body.welcome_channel_id === '123456789012345678');
  check('enregistrement confirmé', doc.getElementById('status').textContent === 'Saved',
    doc.getElementById('status').textContent);
}

// --- 4. Page compte --------------------------------------------------------
async function testAccount() {
  console.log('\naccount.html');
  const html = fs.readFileSync(path.join(ROOT, 'site', 'account.html'), 'utf8');
  const code = extractInlineScript(html);

  check('un seul formulaire', (html.match(/<form/g) || []).length === 1);
  check('dictionnaires avant le script inline', html.indexOf('lang/en.js') < html.indexOf('<script>\n(function () {'));

  const signedOut = {
    authenticated: false,
    guilds: [{ guildId: '1', name: 'Nebula' }],
    guildId: '1',
    consent: null
  };

  const calls = [];
  function fetchStub(url, options) {
    calls.push({ url, options: options || {} });
    if (url === '/api/session') {
      return Promise.resolve({ ok: true, status: 200, json: async () => signedOut });
    }
    return Promise.resolve({ ok: true, status: 200, json: async () => ({ ok: true }) });
  }

  const doc = makeDocument([
    'signed', 'consents', 'forms', 'form', 'who', 'mode', 'status',
    'session-status', 'guild', 'consent-list', 'consent-guild', 'no-servers',
    'submit', 'signout', 'tab-signin', 'tab-signup', 'code', 'username', 'password',
    'access', 'access-list', 'access-form', 'access-id', 'access-level',
    'access-guild', 'access-status', 'access-grant'
  ]);

  const ctx = {
    window: { location: { protocol: 'https:' } },
    document: doc,
    console: { assert: () => {}, log: () => {}, error: () => {} },
    setTimeout: () => 0,
    fetch: fetchStub,
    Date,
    Intl,
    Number,
    Math,
    String,
    JSON,
    Array,
    Object,
    Boolean
  };
  ctx.window.fetch = fetchStub;
  ctx.window.document = doc;

  vm.createContext(ctx);
  vm.runInContext(code, ctx, { filename: 'account.html' });
  await new Promise((resolve) => setImmediate(resolve));

  check('session lue au chargement', calls[0]?.url === '/api/session', calls[0]?.url);
  check('cookie envoyé', calls[0]?.options.credentials === 'same-origin');
  check('formulaire visible sans compte', doc.getElementById('forms').hidden === false);
  check('session masquée sans compte', doc.getElementById('signed').hidden === true);
  check('consentements masqués sans compte', doc.getElementById('consents').hidden === true);
  check('accès masqués sans compte', doc.getElementById('access').hidden === true);
  check('serveurs listés', doc.getElementById('guild').children.length === 1);

  // Passage en création de compte : le champ code apparaît.
  doc.getElementById('tab-signup').listeners.click[0]();
  check('mode création de compte', doc.getElementById('submit').textContent === 'Create the account',
    doc.getElementById('submit').textContent);

  doc.getElementById('username').value = 'swann';
  doc.getElementById('password').value = 'motdepasse123';
  doc.getElementById('code').value = 'abc123';

  await doc.getElementById('form').listeners.submit[0]({ preventDefault() {} });
  await new Promise((resolve) => setImmediate(resolve));

  const post = calls.find((c) => c.url === '/api/register');
  check('POST /api/register', Boolean(post), String(post?.url));
  check('cookie envoyé à l’inscription', post?.options.credentials === 'same-origin');

  const body = JSON.parse(post?.options.body || '{}');
  check('corps : pseudo', body.username === 'swann', body.username);
  check('corps : code en majuscules', body.code === 'ABC123', body.code);

  await testAccountOwner(html, code);
}

// Un propriétaire du site voit la section d'accès et peut en retirer un.
async function testAccountOwner(html, code) {
  const session = {
    authenticated: true,
    user: { userId: '111111111111111111', username: 'proprietaire' },
    guilds: [{ guildId: '1', name: 'Nebula' }],
    guildId: '1',
    consent: null,
    access: 'write',
    canWrite: true,
    owner: true
  };

  const entries = [
    { userId: '111111111111111111', level: 'write', grantedBy: null, grantedAt: null, owner: true },
    { userId: '222222222222222222', level: 'read', grantedBy: '111111111111111111', grantedAt: '2026-12-01T00:00:00.000Z', owner: false }
  ];

  const calls = [];
  function fetchStub(url, options) {
    calls.push({ url, options: options || {} });
    if (url === '/api/session' || url.startsWith('/api/session?')) {
      return Promise.resolve({ ok: true, status: 200, json: async () => session });
    }
    if (url.startsWith('/api/access')) {
      return Promise.resolve({ ok: true, status: 200, json: async () => ({ entries }) });
    }
    return Promise.resolve({ ok: true, status: 200, json: async () => ({ ok: true }) });
  }

  const doc = makeDocument([
    'signed', 'consents', 'forms', 'form', 'who', 'mode', 'status',
    'session-status', 'guild', 'consent-list', 'consent-guild', 'no-servers',
    'submit', 'signout', 'tab-signin', 'tab-signup', 'code', 'username', 'password',
    'access', 'access-list', 'access-form', 'access-id', 'access-level',
    'access-guild', 'access-status', 'access-grant'
  ]);

  const ctx = {
    window: { location: { protocol: 'https:' } },
    document: doc,
    console: { assert: () => {}, log: () => {}, error: () => {} },
    setTimeout: () => 0,
    fetch: fetchStub,
    Date,
    Intl,
    Number,
    Math,
    String,
    JSON,
    Array,
    Object,
    Boolean
  };
  ctx.window.fetch = fetchStub;
  ctx.window.document = doc;

  vm.createContext(ctx);
  vm.runInContext(code, ctx, { filename: 'account.html' });
  for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setImmediate(resolve));

  check('propriétaire : section d’accès visible', doc.getElementById('access').hidden === false);
  check('propriétaire : accès lus',
    calls.some((c) => c.url === '/api/access?guild=1'), JSON.stringify(calls.map((c) => c.url)));

  const items = doc.getElementById('access-list').children;
  check('une ligne par accès', items.length === 2, String(items.length));

  // Le propriétaire n'a pas de bouton de retrait, l'autre accès en a un.
  const ownerRow = items[0].children;
  const otherRow = items[1].children;
  check('propriétaire sans bouton de retrait', ownerRow.length === 1, String(ownerRow.length));
  check('accès tiers avec bouton de retrait', otherRow.length === 2, String(otherRow.length));

  const removeBtn = otherRow[1];
  check('bouton nommé', removeBtn.textContent === 'Remove', removeBtn.textContent);

  await removeBtn.listeners.click[0]();
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));

  const post = calls.find((c) => c.url.startsWith('/api/access') && c.options.method === 'POST');
  check('retrait : POST /api/access', Boolean(post), String(post?.url));
  const payload = JSON.parse(post?.options.body || '{}');
  check('retrait : cible', payload.userId === '222222222222222222', payload.userId);
  check('retrait : niveau nul', payload.level === null, String(payload.level));

  // Saisie d'un identifiant : la validation écarte ce qui n'est pas un flocon.
  doc.getElementById('access-id').value = 'pas-un-identifiant';
  await doc.getElementById('access-grant').listeners.click[0]({ preventDefault() {} });
  const badPost = calls.filter((c) => c.url.startsWith('/api/access') && c.options.method === 'POST');
  check('identifiant invalide non envoyé', badPost.length === 1, String(badPost.length));

  doc.getElementById('access-id').value = '333333333333333333';
  doc.getElementById('access-level').value = 'write';
  await doc.getElementById('access-grant').listeners.click[0]({ preventDefault() {} });

  const grants = calls.filter((c) => c.url.startsWith('/api/access') && c.options.method === 'POST');
  const granted = JSON.parse(grants[grants.length - 1]?.options.body || '{}');
  check('accord : identifiant envoyé', granted.userId === '333333333333333333', granted.userId);
  check('accord : niveau envoyé', granted.level === 'write', String(granted.level));
}

(async () => {
  testIndex();
  testI18n();
  await testLevels();
  await testLogs();
  await testModules();
  await testAccount();

  console.log(failures ? `\n${failures} échec(s)` : '\nTout est vert');
  process.exit(failures ? 1 : 0);
})();
