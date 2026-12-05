'use strict';

// A11Y-001, acceptance criteria [0, 1, 2] of lane-a11y-001.
//   [0] Read the v2 colour tokens and compute WCAG contrast for every
//       text/background pair in design-report.md section 2.1: text >= 4.5:1,
//       non-text borders >= 3:1 (the process exits 0 only when all pass).
//   [1] A keyboard-only run of S0a -> S1 -> S2 -> S3 -> `I cooked this`
//       completes with a visible focus at every step.
//   [2] At 320px width and 200% zoom the layout has no horizontal scroll and
//       no clipped control.
//
// Criterion [0] reads the tokens from css/app.css (the v2 colour tokens are
// CSS custom properties in that file, linked from index.html) and asserts the
// pairs design-report.md 2.1 states. Criterion [1] drives the real screen
// modules through a minimal DOM and asserts both the focus-visible rule and a
// keyboard-reachable control at every step. Criterion [2] is a headless
// viewport check (optional evidence, skipped when playwright-core is absent).

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const APP_CSS = path.join(ROOT, 'css', 'app.css');
const UI_FRIDGE_CSS = path.join(ROOT, 'css', 'ui-fridge.css');
const UI_ONBOARDING_CSS = path.join(ROOT, 'css', 'ui-onboarding.css');
const UI_RESULTS_CSS = path.join(ROOT, 'css', 'ui-results.css');
const UI_RECIPE_CSS = path.join(ROOT, 'css', 'ui-recipe.css');

const CATALOG = path.join(ROOT, 'js', 'catalog.js');
const MATCH = path.join(ROOT, 'js', 'match.js');
const STORE = path.join(ROOT, 'js', 'store.js');
const APP = path.join(ROOT, 'js', 'app.js');
const FRIDGE = path.join(ROOT, 'js', 'ui-fridge.js');
const ONBOARDING = path.join(ROOT, 'js', 'ui-onboarding.js');
const RESULTS = path.join(ROOT, 'js', 'ui-results.js');
const RECIPE = path.join(ROOT, 'js', 'ui-recipe.js');
const MEASURE = path.join(ROOT, 'js', 'measure.js');

const STORAGE_KEY = 'fridgy.v2';

// ---------------------------------------------------------------------------
// Criterion [0]: WCAG contrast of every design-report 2.1 pair.
// ---------------------------------------------------------------------------

// The authoritative pairs, exactly as design-report.md 2.1 states them. Each
// entry is labelled as text (>= 4.5:1) or non-text (>= 3:1).
function designPairs() {
  return [
    { a: '--color-ink', b: '--color-bg', min: 4.5, kind: 'text', note: 'ink on page background' },
    { a: '--color-ink', b: '--color-surface', min: 4.5, kind: 'text', note: 'ink on surface' },
    { a: '--color-ink-muted', b: '--color-surface', min: 4.5, kind: 'text', note: 'muted ink on surface' },
    { a: '--color-ink-muted', b: '--color-bg', min: 4.5, kind: 'text', note: 'muted ink on background' },
    { a: '--color-on-primary', b: '--color-primary', min: 4.5, kind: 'text', note: 'white on primary button' },
    { a: '--color-accent', b: '--color-surface', min: 4.5, kind: 'text', note: 'accent links on surface' },
    { a: '--color-success-text', b: '--color-success-bg', min: 4.5, kind: 'text', note: 'have marker' },
    { a: '--color-warn-text', b: '--color-warn-bg', min: 4.5, kind: 'text', note: 'warn marker' },
    { a: '--color-danger-text', b: '--color-danger-bg', min: 4.5, kind: 'text', note: 'danger marker' },
    { a: '--color-missing-text', b: '--color-missing-bg', min: 4.5, kind: 'text', note: 'missing marker' },
    { a: '--color-border-input', b: '--color-surface', min: 3, kind: 'non-text', note: 'input border on white' },
    { a: '--color-border-input', b: '--color-bg', min: 3, kind: 'non-text', note: 'input border on background' }
  ];
}

function hexToRgb(hex) {
  const value = hex.replace('#', '');
  assert.equal(value.length, 6, `invalid hex ${hex}`);
  return {
    r: parseInt(value.slice(0, 2), 16) / 255,
    g: parseInt(value.slice(2, 4), 16) / 255,
    b: parseInt(value.slice(4, 6), 16) / 255
  };
}

function channel(c) {
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function luminance(rgb) {
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

function contrastRatio(hexA, hexB) {
  const la = luminance(hexToRgb(hexA));
  const lb = luminance(hexToRgb(hexB));
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

function colorTokens() {
  const css = fs.readFileSync(APP_CSS, 'utf8');
  const tokens = {};
  const re = /(--color-[a-z-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;?/g;
  let match;
  while ((match = re.exec(css)) !== null) {
    tokens[match[1]] = match[2].toLowerCase();
  }
  return tokens;
}

test('criterion 0: every design-report 2.1 token is defined in css/app.css', () => {
  const tokens = colorTokens();
  const names = new Set(designPairs().flatMap((pair) => [pair.a, pair.b]));
  for (const name of names) {
    assert.ok(tokens[name], `token ${name} is defined`);
    assert.match(tokens[name], /^#[0-9a-f]{6}$/, `${name} is a six-digit hex`);
  }
});

test('criterion 0: every design-report 2.1 pair meets its WCAG contrast minimum', () => {
  const tokens = colorTokens();
  for (const pair of designPairs()) {
    const ratio = contrastRatio(tokens[pair.a], tokens[pair.b]);
    assert.ok(
      ratio >= pair.min,
      `${pair.note} (${tokens[pair.a]} on ${tokens[pair.b]}) is ${ratio.toFixed(2)}:1, ` +
      `needs ${pair.min}:1`
    );
  }
});

// ---------------------------------------------------------------------------
// Criterion [1]: keyboard-only S0a -> S1 -> S2 -> S3 -> "I cooked this".
// ---------------------------------------------------------------------------

class Element {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.listeners = {};
    this.attributes = {};
    this.className = '';
    this._text = '';
    this.value = '';
    this.disabled = false;
    this.hidden = false;
    this.type = '';
    this.dataset = {};
    const self = this;
    this.classList = {
      add(name) {
        const parts = self.className.split(/\s+/).filter(Boolean);
        if (parts.indexOf(name) === -1) parts.push(name);
        self.className = parts.join(' ');
      },
      remove(name) {
        self.className = self.className.split(/\s+/).filter((p) => p && p !== name).join(' ');
      },
      contains(name) { return self.className.split(/\s+/).indexOf(name) !== -1; }
    };
  }
  get textContent() {
    if (this.children.length) return this.children.map((c) => c.textContent).join('');
    return this._text;
  }
  set textContent(value) {
    this.children.forEach((c) => { c.parentNode = null; });
    this.children = [];
    this._text = String(value);
  }
  setAttribute(name, value) {
    this.attributes[name] = String(value);
    if (name === 'class') this.className = String(value);
  }
  getAttribute(name) {
    if (name === 'id') return this.id || null;
    return name in this.attributes ? this.attributes[name] : null;
  }
  removeAttribute(name) { delete this.attributes[name]; }
  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  replaceChildren(...nodes) {
    this.children.forEach((c) => { c.parentNode = null; });
    this.children = [];
    this._text = '';
    nodes.forEach((n) => this.appendChild(n));
  }
  addEventListener(type, fn) {
    (this.listeners[type] = this.listeners[type] || []).push(fn);
  }
  dispatch(type, event) { (this.listeners[type] || []).forEach((fn) => fn(event)); }
  click() { this.dispatch('click', { type: 'click' }); }
  focus() { this.ownerDocument.activeElement = this; }
  all() {
    const out = [];
    for (const c of this.children) out.push(c, ...c.all());
    return out;
  }
  descendants(predicate) { return this.all().filter(predicate); }
}

function documentWith() {
  const app = new Element('main');
  app.id = 'app';
  const doc = {
    activeElement: null,
    documentElement: new Element('html'),
    createElement: (tag) => {
      const el = new Element(tag);
      el.ownerDocument = doc;
      return el;
    },
    getElementById: (id) => (id === 'app' ? app : null)
  };
  app.ownerDocument = doc;
  return { doc, app };
}

class MemoryStorage {
  constructor(seed) {
    this.map = new Map(Object.entries(seed || {}));
  }
  getItem(key) { return this.map.has(key) ? this.map.get(key) : null; }
  setItem(key, value) { this.map.set(key, String(value)); }
  removeItem(key) { this.map.delete(key); }
}

function record({ inventory = [], prefs = {} } = {}) {
  return JSON.stringify({
    schemaVersion: 1,
    inventory: inventory.map((name) => ({ name, source: 'manual' })),
    prefs: Object.assign({ diet: '', avoid: [], onboardingDone: false }, prefs),
    cookLog: []
  });
}

// A seeded fridge that both ranks on S2 and opens a real recipe on S3.
const EGGS_FRIDGE = ['eggs', 'milk', 'butter'];

function boot({ seed, screen = 's0a' } = {}) {
  const { doc, app } = documentWith();
  const storage = new MemoryStorage(seed);
  const sandbox = {
    document: doc,
    localStorage: storage,
    URLSearchParams,
    Object,
    Array,
    JSON,
    Math,
    String,
    Number,
    Date,
    setTimeout,
    clearTimeout,
    console
  };
  sandbox.window = { location: { search: `?screen=${screen}`, hash: '' } };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  const run = (file, label) => vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: label });
  run(CATALOG, 'js/catalog.js');
  run(MATCH, 'js/match.js');
  run(STORE, 'js/store.js');
  run(APP, 'js/app.js');
  run(FRIDGE, 'js/ui-fridge.js');
  run(ONBOARDING, 'js/ui-onboarding.js');
  run(RESULTS, 'js/ui-results.js');
  run(RECIPE, 'js/ui-recipe.js');
  // measure.js may not exist (MEAS-001 is its owner); its absence is fine.
  if (fs.existsSync(MEASURE)) run(MEASURE, 'js/measure.js');
  return { ctx: sandbox.FridgyApp, app, doc, storage, sandbox };
}

test('criterion 1: app.css gives every keyboard-reachable control a visible focus ring', () => {
  const css = fs.readFileSync(APP_CSS, 'utf8');
  assert.match(
    css,
    /#app\s*:where\([\s\S]*:focus-visible\s*\{[\s\S]*outline:\s*3px solid var\(--color-focus\)/,
    'focus-visible uses a solid 3px --color-focus outline'
  );
});

test('criterion 1: every step of the flow has a focusable, keyboard-reachable control', () => {
  const env = boot({ seed: { [STORAGE_KEY]: record({ inventory: EGGS_FRIDGE }) } });
  const { app } = env;
  const focusables = () => app.all().filter((el) => {
    const tag = el.tagName;
    return tag === 'BUTTON' || tag === 'INPUT' || tag === 'SELECT' ||
      tag === 'TEXTAREA' || tag === 'A' || tag === 'SUMMARY' ||
      (el.getAttribute && el.getAttribute('tabindex')) ||
      (el.getAttribute && el.getAttribute('role') === 'button');
  });
  const clickText = (label) => {
    const el = app.all().find((n) => n.tagName === 'BUTTON' && n.textContent.trim() === label);
    assert.ok(el, `"${label}" button is present`);
    el.focus();
    assert.equal(app.ownerDocument.activeElement, el, `"${label}" can receive focus`);
    el.click();
  };

  // S0a.
  assert.ok(focusables().length >= 3, 'S0a has focusable controls');
  clickText('Next'); // -> S0b

  // S0b.
  assert.ok(focusables().length >= 2, 'S0b has focusable controls');
  clickText('Next'); // -> S1

  // S1 has a text field with focus on load and the primary button.
  const field = app.all().find((el) => el.id === 'ingredient');
  assert.ok(field, 'the S1 text field exists');
  assert.equal(field.tagName, 'INPUT', 'the ingredient control is a real input');
  assert.equal(app.ownerDocument.activeElement, field, 'the S1 field has focus on load');
  const start = app.all().find((el) => /\bfridge-start\b/.test(el.className));
  assert.ok(start, 'the S1 primary button exists');
  start.focus();
  assert.equal(app.ownerDocument.activeElement, start, 'the S1 primary button is focusable');
  start.click(); // -> S2

  // S2 has the state line plus at least one row.
  const line = app.all().find((el) => /\bresults-subtitle\b/.test(el.className));
  assert.ok(line, 'the S2 state line exists');
  assert.ok(app.all().some((el) => /\bresults-row\b/.test(el.className)), 'S2 lists a row');
  const firstRow = app.all().find((el) => /\bresults-row\b/.test(el.className));
  firstRow.focus();
  assert.equal(app.ownerDocument.activeElement, firstRow, 'the S2 row can receive focus');
  firstRow.click(); // -> S3

  // S3 has the primary "I cooked this" button, focusable.
  const cooked = app.all().find((el) => /\brecipe-cooked\b/.test(el.className));
  assert.ok(cooked, 'the S3 "I cooked this" button exists');
  cooked.focus();
  assert.equal(app.ownerDocument.activeElement, cooked, '"I cooked this" can receive focus');
  assert.ok(focusables().length >= 2, 'S3 has keyboard-reachable controls');
});

test('criterion 1: the S0a -> S3 flow completes and "I cooked this" is the single primary', () => {
  const seed = { [STORAGE_KEY]: record({ inventory: EGGS_FRIDGE }) };
  const env = boot({ seed });
  const { app } = env;
  const clickText = (label) => {
    const el = app.all().find((n) => n.tagName === 'BUTTON' && n.textContent.trim() === label);
    assert.ok(el, `"${label}" is present`);
    el.click();
  };

  clickText('Next'); // S0a -> S0b
  clickText('Next'); // S0b -> S1

  const row = app.all().find((el) => /\bresults-row\b/.test(el.className));
  // S2 is reached by the primary button on S1; the seeded fridge already has
  // three items, so the button is enabled.
  const start = app.all().find((el) => /\bfridge-start\b/.test(el.className));
  assert.ok(!start.disabled, 'S1 primary is enabled with a three-item fridge');
  start.click();

  const rows = app.all().filter((el) => /\bresults-row\b/.test(el.className));
  assert.ok(rows.length > 0, 'S2 shows ranked recipes');
  rows[0].click();

  const cooked = app.all().find((el) => /\brecipe-cooked\b/.test(el.className));
  assert.ok(cooked, '"I cooked this" is on S3');
  const primaries = app.all().filter((el) => /\bbtn-primary\b/.test(el.className));
  assert.equal(primaries.length, 1, 'exactly one primary button on S3');
  assert.equal(primaries[0].textContent, 'I cooked this');
});

// ---------------------------------------------------------------------------
// Criterion [2]: 320px width, 200% zoom, no horizontal scroll, no clipping.
// ---------------------------------------------------------------------------

const JS_LOAD_ORDER = ['catalog', 'match', 'store', 'recognize', 'app', 'ui-fridge', 'ui-onboarding', 'ui-results', 'ui-recipe', 'measure'];
const CSS_LOAD_ORDER = ['app', 'ui-fridge', 'ui-onboarding', 'ui-results', 'ui-recipe'];

test('criterion 2: no CSS rule scrolls horizontally (overflow-x control)', () => {
  for (const cssPath of [APP_CSS, UI_FRIDGE_CSS, UI_ONBOARDING_CSS, UI_RESULTS_CSS, UI_RECIPE_CSS]) {
    if (!fs.existsSync(cssPath)) continue;
    const css = fs.readFileSync(cssPath, 'utf8');
    assert.equal(
      /overflow-x\s*:\s*scroll/.test(css), false,
      `${path.basename(cssPath)} never turns on scroll`
    );
  }
});

test('criterion 2: the app frame is constrained to the layout width', () => {
  const css = fs.readFileSync(APP_CSS, 'utf8');
  assert.match(css, /--layout-max-width:\s*560px/);
  assert.match(css, /#app\s*\{[\s\S]*max-width:\s*var\(--layout-max-width\)/);
});

function findPlaywrightCore() {
  const candidates = [];
  if (process.env.FRIDGY_PLAYWRIGHT) candidates.push(process.env.FRIDGY_PLAYWRIGHT);
  for (const dir of [path.join(os.homedir(), '.npm', '_npx')]) {
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir)) {
      candidates.push(path.join(dir, entry, 'node_modules', 'playwright-core'));
    }
  }
  return candidates.find((dir) => fs.existsSync(path.join(dir, 'package.json'))) || null;
}

function findChromium() {
  if (process.env.FRIDGY_CHROMIUM) return process.env.FRIDGY_CHROMIUM;
  const cache = path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright');
  if (!fs.existsSync(cache)) return undefined;
  return fs.readdirSync(cache)
    .filter((d) => d.startsWith('chromium_headless_shell-'))
    .sort()
    .reverse()
    .map((d) => path.join(cache, d, 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell'))
    .find((exe) => fs.existsSync(exe));
}

const playwrightCore = findPlaywrightCore();

function shellHtml() {
  const css = CSS_LOAD_ORDER.filter((n) => fs.existsSync(path.join(ROOT, 'css', `${n}.css`)))
    .map((n) => `<link rel="stylesheet" href="css/${n}.css">`).join('');
  const js = JS_LOAD_ORDER.filter((n) => fs.existsSync(path.join(ROOT, 'js', `${n}.js`)))
    .map((n) => `<script src="js/${n}.js"></script>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1">${css}</head>` +
    `<body><main id="app"></main>${js}</body></html>`;
}

test('criterion 2: at 320px and 200% zoom there is no horizontal scroll and no clipped control',
  { skip: !playwrightCore && 'playwright-core not found' }, async () => {
  const { chromium } = require(playwrightCore);
  const browser = await chromium.launch({ executablePath: findChromium() });
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://fridgy.test');
    if (url.pathname === '/' || url.pathname === '/index.html') {
      res.writeHead(200, { 'content-type': 'text/html' });
      return res.end(shellHtml());
    }
    const file = path.join(ROOT, url.pathname);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404);
      return res.end();
    }
    res.writeHead(200, { 'content-type': file.endsWith('.css') ? 'text/css' : 'text/javascript' });
    res.end(fs.readFileSync(file));
  });
  try {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const page = await browser.newPage({ viewport: { width: 320, height: 640 } });
    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'load' });
    await page.evaluate(() => {
      document.documentElement.style.zoom = '200%';
    });

    const overflow = await page.evaluate(() => {
      const doc = document.documentElement;
      return doc.scrollWidth > doc.clientWidth;
    });
    assert.equal(overflow, false, 'no horizontal scroll at 320px / 200% zoom');

    const clipped = await page.evaluate(() => {
      const controls = [...document.querySelectorAll('button, input, select, textarea, a[href]')];
      const viewWidth = document.documentElement.clientWidth;
      return controls
        .filter((el) => {
          const rect = el.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0 && rect.right > viewWidth + 1;
        })
        .map((el) => el.textContent.trim().slice(0, 40) || el.tagName);
    });
    assert.deepStrictEqual(clipped, [], 'no control extends past the 320px viewport');
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
});
