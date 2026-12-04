'use strict';

// UI-007, acceptance criteria 0-5 of lane-ui-007.
// The module under test is js/ui-fridge.js loaded through the real shell
// (js/app.js) together with js/store.js, js/recognize.js and js/match.js into
// a node:vm context with a minimal DOM and a test-double localStorage.
// Criterion 6 (measure.js hand-off) belongs to a later criterion unit and is
// not asserted here.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const CATALOG = path.join(ROOT, 'js', 'catalog.js');
const MATCH = path.join(ROOT, 'js', 'match.js');
const APP = path.join(ROOT, 'js', 'app.js');
const FRIDGE = path.join(ROOT, 'js', 'ui-fridge.js');
const FRIDGE_CSS = path.join(ROOT, 'css', 'ui-fridge.css');
const STORE = path.join(ROOT, 'js', 'store.js');
const RECOGNIZE = path.join(ROOT, 'js', 'recognize.js');

// --- minimal DOM (subset sufficient for ui-fridge.js / app.js / store.js) --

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
      contains(name) {
        return self.className.split(/\s+/).indexOf(name) !== -1;
      },
    };
  }

  get textContent() {
    if (this.children.length) return this.children.map((c) => c.textContent).join('');
    return this._text;
  }
  set textContent(value) {
    this.detachChildren();
    this._text = String(value);
  }
  detachChildren() {
    this.children.forEach((c) => { c.parentNode = null; });
    this.children = [];
  }
  setAttribute(name, value) {
    this.attributes[name] = String(value);
    if (name === 'class') this.className = String(value);
  }
  getAttribute(name) {
    return name in this.attributes ? this.attributes[name] : null;
  }
  removeAttribute(name) {
    delete this.attributes[name];
  }
  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  addEventListener(type, fn) {
    (this.listeners[type] = this.listeners[type] || []).push(fn);
  }
  dispatch(type, event) {
    (this.listeners[type] || []).forEach((fn) => fn(event));
  }
  click() { this.dispatch('click', { type: 'click' }); }
  focus() {
    if (arguments.length !== 0) throw new TypeError('focus() takes no arguments');
    this.ownerDocument.activeElement = this;
  }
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
    getElementById: (id) => (id === 'app' ? app : null),
  };
  app.ownerDocument = doc;
  return { doc, app };
}

class MemoryStorage {
  constructor(seed) {
    this.map = new Map(Object.entries(seed || {}));
    this.writes = [];
  }
  getItem(key) { return this.map.has(key) ? this.map.get(key) : null; }
  setItem(key, value) { this.map.set(key, String(value)); this.writes.push(key); }
  removeItem(key) { this.map.delete(key); }
  snapshot() { return JSON.stringify([...this.map.entries()]); }
}

// Every outbound channel a browser could use is spied: a call fails the
// "stays on device" criterion instead of silently reaching the network.
function networkSpies() {
  const calls = [];
  const record = (name) => (...args) => { calls.push(name); return Promise.resolve({ ok: true }); };
  const fetch = record('fetch');
  fetch.calls = calls;
  return {
    calls,
    fetch,
    XMLHttpRequest: function () { calls.push('XMLHttpRequest'); },
    navigator: { sendBeacon: function () { calls.push('sendBeacon'); return true; } },
  };
}

// boot() mounts the real shell (js/app.js) plus every module index.html loads
// up to ui-fridge.js, including js/match.js so ranking can be asserted. A
// seed lets a second boot() stand for a page reload with the same storage.
function boot(seed) {
  const { doc, app } = documentWith();
  const storage = new MemoryStorage(seed);
  const net = networkSpies();
  const sandbox = {
    document: doc,
    localStorage: storage,
    navigator: net.navigator,
    fetch: net.fetch,
    XMLHttpRequest: net.XMLHttpRequest,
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
    console,
  };
  sandbox.window = { location: { search: '?screen=s1' }, fetch: net.fetch };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  const run = (file, label) => vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: label });
  // index.html load order (data block is inlined in the real file and not
  // needed here; catalog/match/store/recognize precede app/ui-fridge).
  run(CATALOG, 'js/catalog.js');
  run(MATCH, 'js/match.js');
  run(STORE, 'js/store.js');
  run(RECOGNIZE, 'js/recognize.js');
  run(APP, 'js/app.js');
  run(FRIDGE, 'js/ui-fridge.js');
  return { ctx: sandbox.FridgyApp, app, doc, sandbox, storage, net };
}

function q(app, predicate) { return app.all().filter(predicate); }
function primaryOf(app) { return app.all().filter((el) => /\bbtn-primary\b/.test(el.className)); }
function photoButton(app) { return app.all().find((el) => /\bfridge-photo\b/.test(el.className)); }
function photoInput(app) { return app.all().find((el) => /\bfridge-photo-input\b/.test(el.className)); }
function simNotice(app) { return app.all().find((el) => /\bfridge-sim\b/.test(el.className)); }
function photoChips(app) { return app.all().filter((el) => /\bphoto-chip\b/.test(el.className) && !/\bphoto-chip-(name|toggle)\b/.test(el.className)); }

// --- criterion 0: secondary photo button, still one primary ----------------

test('criterion 0: S1 shows a secondary "Add a photo of your fridge" button', () => {
  const env = boot();
  const btn = photoButton(env.app);
  assert.ok(btn, 'the photo button exists');
  assert.equal(btn.tagName, 'BUTTON');
  assert.match(btn.textContent, /Add a photo of your fridge/);
  assert.ok(btn.classList.contains('btn-secondary'), 'the photo control is secondary, not primary');
  assert.ok(!/\bbtn-primary\b/.test(btn.className), 'the photo control is not styled primary');
});

test('criterion 0: the photo input accepts images and allows camera capture', () => {
  const env = boot();
  const input = photoInput(env.app);
  assert.ok(input, 'a file input exists');
  assert.equal(input.type, 'file');
  assert.equal(input.getAttribute('accept'), 'image/*');
  assert.equal(input.getAttribute('capture'), 'environment');
});

test('criterion 0: the primary button stays "What can I cook?" and is still the only primary', () => {
  const env = boot();
  const primary = primaryOf(env.app);
  assert.equal(primary.length, 1, 'exactly one primary button');
  assert.equal(primary[0].textContent, 'What can I cook?');
});

// --- criterion 1: recognized chips with kept/removed toggle ----------------

test('criterion 1: choosing a photo shows a list of recognized chips, all kept by default', () => {
  const env = boot();
  const input = photoInput(env.app);
  input.dispatch('change', {});
  const chips = photoChips(env.app);
  assert.ok(chips.length >= 1, 'recognized chips are listed');
  chips.forEach((chip) => {
    const toggle = chip.descendants((el) => /\bphoto-chip-toggle\b/.test(el.className))[0];
    assert.ok(toggle, 'each recognized item has a state toggle');
    assert.equal(toggle.textContent, 'kept', 'default state is kept');
    assert.equal(toggle.getAttribute('aria-pressed'), 'true');
  });
});

test('criterion 1: one click toggles kept -> removed and back', () => {
  const env = boot();
  const input = photoInput(env.app);
  input.dispatch('change', {});

  const firstChip = photoChips(env.app)[0];
  const nameEl = firstChip.descendants((el) => /\bphoto-chip-name\b/.test(el.className))[0];
  const name = nameEl.textContent;

  const toggleFor = () => photoChips(env.app)
    .find((c) => c.descendants((el) => /\bphoto-chip-name\b/.test(el.className))[0].textContent === name)
    .descendants((el) => /\bphoto-chip-toggle\b/.test(el.className))[0];

  // After each toggle the list is re-rendered, so re-query the toggle node.
  toggleFor().click();
  assert.equal(toggleFor().textContent, 'removed');
  assert.equal(toggleFor().getAttribute('aria-pressed'), 'false');

  toggleFor().click();
  assert.equal(toggleFor().textContent, 'kept');
  assert.equal(toggleFor().getAttribute('aria-pressed'), 'true');
});

test('criterion 1: a recognized toggle is a real button keyboard-reachable', () => {
  const env = boot();
  const input = photoInput(env.app);
  input.dispatch('change', {});
  const toggle = photoChips(env.app)[0]
    .descendants((el) => /\bphoto-chip-toggle\b/.test(el.className))[0];
  assert.equal(toggle.tagName, 'BUTTON');
  assert.equal(toggle.type, 'button');
});

test('criterion 1: toggling a recognized item updates the inventory (kept enters, removed leaves)', () => {
  const env = boot();
  const input = photoInput(env.app);
  input.dispatch('change', {});

  const firstName = env.ctx.state.inventory.map((i) => i.name);
  assert.ok(firstName.length >= 1, 'starts in inventory (all kept)');

  const chip = photoChips(env.app)[0];
  const name = chip.descendants((el) => /\bphoto-chip-name\b/.test(el.className))[0].textContent;
  const toggle = chip.descendants((el) => /\bphoto-chip-toggle\b/.test(el.className))[0];

  toggle.click();
  assert.ok(!env.ctx.state.inventory.some((i) => i.name.toLowerCase() === name.toLowerCase()),
    'removed item is not in the inventory');
});

// --- criterion 2: simulated notice, no AI/detection claim -----------------

test('criterion 2: "Simulated recognition for the demo" sits next to the list', () => {
  const env = boot();
  const notice = simNotice(env.app);
  assert.ok(notice, 'the simulated-recognition notice is present');
  assert.equal(notice.textContent, 'Simulated recognition for the demo');
});

test('criterion 2: no UI string claims AI or automatic detection by a model', () => {
  const env = boot();
  const text = env.app.textContent.toLowerCase();
  const banned = ['artificial intelligence', ' ai ', 'automatic detection', 'auto-detected', 'model detects', 'recognized by ai'];
  for (const phrase of banned) {
    assert.ok(!text.includes(phrase), `no "${phrase}" claim`);
  }
});

// --- stylesheet: photo toggle is at least 44x44 ---------------------------

test('criterion 1: ui-fridge.css sizes photo toggles at 44px from the token', () => {
  const css = fs.readFileSync(FRIDGE_CSS, 'utf8');
  const rule = css.match(/\.photo-chip-toggle\s*\{([^}]*)\}/);
  assert.ok(rule, '.photo-chip-toggle rule exists');
  assert.match(rule[1], /min-width:\s*var\(--size-touch-min\)/);
  assert.match(rule[1], /min-height:\s*var\(--size-touch-min\)/);
});

// --- helpers for criteria 3-5 ---------------------------------------------

function chipToggles(app) { return app.all().filter((el) => /\bphoto-chip-toggle\b/.test(el.className)); }
function chipNames(app) {
  return photoChips(app).map((c) => c.descendants((el) => /\bphoto-chip-name\b/.test(el.className))[0].textContent);
}
function toggleByName(app, name) {
  const chip = photoChips(app)
    .find((c) => c.descendants((el) => /\bphoto-chip-name\b/.test(el.className))[0].textContent === name);
  return chip && chip.descendants((el) => /\bphoto-chip-toggle\b/.test(el.className))[0];
}
function invNames(ctx) { return ctx.state.inventory.map((i) => i.name.toLowerCase()); }
function invItem(ctx, name) {
  return ctx.state.inventory.find((i) => i.name.toLowerCase() === String(name).toLowerCase());
}
function persistedInventory(env) {
  const raw = env.storage.getItem('fridgy.v2');
  return raw ? JSON.parse(raw).inventory : [];
}
function deviceText(app) { return app.all().find((el) => /\bfridge-device\b/.test(el.className)); }

function choosePhoto(env) {
  const input = photoInput(env.app);
  // A browser fires `input` then `change`; the bytes are never read here.
  input.dispatch('input', {});
  input.dispatch('change', {});
  return input;
}

function addManual(env, name) {
  const field = env.app.all().find((el) => el.id === 'ingredient');
  field.value = name;
  env.app.all()
    .find((el) => /\bfridge-add\b/.test(el.className))
    .click();
}

// --- criterion 3: only kept chips enter inventory, and survive a reload ----

test('criterion 3: every kept chip defaults into the inventory with source photo-sim', () => {
  const env = boot();
  choosePhoto(env);
  const names = chipNames(env.app);
  assert.ok(names.length >= 1);
  for (const name of names) {
    const item = invItem(env.ctx, name);
    assert.ok(item, `${name} is in the inventory`);
    assert.equal(item.source, 'photo-sim');
  }
});

test('criterion 3: a removed chip appears in no inventory, ranking, have marker or cook log', () => {
  const env = boot();
  choosePhoto(env);
  const removed = chipNames(env.app)[0];
  toggleByName(env.app, removed).click();

  assert.equal(toggleByName(env.app, removed).textContent, 'removed');
  assert.ok(!invNames(env.ctx).includes(removed.toLowerCase()), 'not in the inventory');
  assert.ok(!persistedInventory(env).some((i) => i.name.toLowerCase() === removed.toLowerCase()),
    'not persisted either');

  const catalog = env.sandbox.FridgyCatalog || env.sandbox.FridgyData;
  const ranked = env.sandbox.FridgyCore.rank(env.ctx.state.inventory, env.ctx.state.prefs, catalog, {});
  for (const result of ranked) {
    assert.ok(!result.have.some((n) => n.toLowerCase() === removed.toLowerCase()),
      `${removed} is not a "have" in ${result.id}`);
  }
  // No recipe lists the removed item as available: ranking never carries it.
  const everyHave = ranked.flatMap((r) => r.have.map((n) => n.toLowerCase()));
  assert.ok(!everyHave.includes(removed.toLowerCase()), 'ranking records no have marker for it');

  assert.deepStrictEqual(env.ctx.state.cookLog, [], 'nothing is written to the cook log');
});

test('criterion 3: kept chips survive a reload through the store', () => {
  const first = boot();
  choosePhoto(first);
  const kept = chipNames(first.app);
  assert.ok(kept.length >= 1);
  const seed = { [first.storage.key || 'fridgy.v2']: first.storage.getItem('fridgy.v2') };
  assert.ok(seed['fridgy.v2'], 'the store holds a record');

  const second = boot(seed);
  const names = invNames(second.ctx);
  for (const name of kept) {
    assert.ok(names.includes(name.toLowerCase()), `${name} survives the reload`);
    assert.equal(invItem(second.ctx, name).source, 'photo-sim');
  }
});

test('criterion 3: a removed chip stays out after a reload', () => {
  const first = boot();
  choosePhoto(first);
  const removed = chipNames(first.app)[0];
  toggleByName(first.app, removed).click();
  const seed = { 'fridgy.v2': first.storage.getItem('fridgy.v2') };

  const second = boot(seed);
  assert.ok(!invNames(second.ctx).includes(removed.toLowerCase()),
    `${removed} does not return after a reload`);
});

// --- criterion 4: the photo is read on the device only --------------------

test('criterion 4: "Photo stays on your device" is shown next to the list', () => {
  const env = boot();
  const text = deviceText(env.app);
  assert.ok(text, 'the on-device notice is present');
  assert.match(text.textContent, /Photo stays on your device/);
});

test('criterion 4: choosing a photo makes no fetch, XHR or beacon call', () => {
  const env = boot();
  choosePhoto(env);
  chipToggles(env.app)[0].click();
  assert.deepStrictEqual(env.net.calls, [], 'no network channel was touched');
});

test('criterion 4: no image bytes reach any storage key', () => {
  const env = boot();
  choosePhoto(env);
  toggleByName(env.app, chipNames(env.app)[0]).click();
  const blob = env.storage.snapshot();
  assert.ok(!/data:image/i.test(blob), 'no image data URI in storage');
  assert.ok(!/base64|iVBORw0KGgo|\/9j\//i.test(blob), 'no base64 image signature in storage');
  assert.ok(!/\bBlob\b/.test(blob), 'no blob reference in storage');
});

// --- criterion 5: manual add shares the list, source tags, no duplicate ----

test('criterion 5: manual chips carry source:manual, recognized chips source:photo-sim', () => {
  const env = boot();
  addManual(env, 'rice');
  choosePhoto(env);
  const manual = invItem(env.ctx, 'rice');
  assert.ok(manual, 'the manual chip is in the inventory');
  assert.equal(manual.source, 'manual');
  const rec = chipNames(env.app)[0];
  assert.equal(invItem(env.ctx, rec).source, 'photo-sim');
});

test('criterion 5: a manual name equal to a recognized chip (any case) is not added twice', () => {
  const env = boot();
  choosePhoto(env);
  const name = invNames(env.ctx)[0];
  addManual(env, name);
  addManual(env, name.toUpperCase());
  const matches = env.ctx.state.inventory.filter((i) => i.name.toLowerCase() === name.toLowerCase());
  assert.equal(matches.length, 1, 'still exactly one chip for that name');
  assert.equal(matches[0].source, 'photo-sim', 'the recognized chip is kept, not duplicated');
});

test('criterion 5: a recognized name equal to an existing manual chip is not added twice', () => {
  const env = boot();
  const recognize = env.sandbox.FridgyRecognize;
  const fixture = recognize.recognize({ sampleId: 'fridge-door' });
  const first = fixture.items[0].name;
  addManual(env, first.toUpperCase());
  choosePhoto(env);
  const matches = env.ctx.state.inventory.filter((i) => i.name.toLowerCase() === first.toLowerCase());
  assert.equal(matches.length, 1, 'still exactly one chip for that name');
  assert.equal(matches[0].source, 'manual', 'the manual chip is not replaced');
});

// --- headless evidence: the real file input path, bytes never read --------

function findPlaywrightCore() {
  const candidates = [];
  if (process.env.FRIDGY_PLAYWRIGHT) candidates.push(process.env.FRIDGY_PLAYWRIGHT);
  for (const dir of [path.join(os.homedir(), '.npm', '_npx')]) {
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir)) candidates.push(path.join(dir, entry, 'node_modules', 'playwright-core'));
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
  const css = ['app', 'ui-fridge'].map((n) => `<link rel="stylesheet" href="css/${n}.css">`).join('');
  const js = ['catalog', 'match', 'store', 'recognize', 'app', 'ui-fridge']
    .map((n) => `<script src="js/${n}.js"></script>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${css}</head><body><main id="app"></main>${js}</body></html>`;
}

test('evidence: a real chosen file is never read and the list appears within 300ms',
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
    const page = await browser.newPage({ viewport: { width: 360, height: 640 } });
    const requests = [];
    page.on('request', (r) => requests.push(r.url()));
    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'load' });
    const before = requests.length;

    // Instrument the input: prove no reader (FileReader/arrayBuffer/text) runs.
    await page.evaluate(() => {
      window.__reads = 0;
      if (window.FileReader) {
        const orig = FileReader.prototype.readAsDataURL;
        FileReader.prototype.readAsDataURL = function () { window.__reads += 1; return orig.apply(this, arguments); };
      }
      const input = document.querySelector('.fridge-photo-input');
      input.addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        if (f && typeof f.arrayBuffer === 'function') {
          const orig = f.arrayBuffer.bind(f);
          f.arrayBuffer = function () { window.__reads += 1; return orig(); };
        }
      }, true);
    });

    await page.setInputFiles('.fridge-photo-input', {
      name: 'fridge.png',
      mimeType: 'image/png',
      buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]),
    });

    const elapsed = await page.evaluate(() => {
      const start = performance.now();
      return new Promise((resolve) => {
        (function tick() {
          if (document.querySelector('.photo-chip')) return resolve(performance.now() - start);
          if (performance.now() - start > 1000) return resolve(-1);
          requestAnimationFrame(tick);
        })();
      });
    });
    assert.ok(elapsed >= 0 && elapsed <= 300, `list appeared after ${elapsed}ms`);
    assert.equal(await page.evaluate(() => window.__reads), 0, 'the file was never read');
    const network = requests.slice(before).filter((u) => !u.endsWith('.png'));
    assert.deepStrictEqual(network, [], 'choosing the photo triggers no network request');
    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }));
    assert.ok(!/data:image|iVBORw0KGgo/.test(stored), 'no image bytes in storage');
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
});
