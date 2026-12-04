'use strict';

// UI-002, acceptance criteria 0-2 of lane-ui-002.
// The module under test is js/ui-fridge.js loaded through the real shell
// (js/app.js) into a node:vm context with a minimal DOM and a test-double
// localStorage. Behaviour that only a layout engine can prove (measured
// timing, computed sizes) is checked in headless Chromium when Playwright
// is available.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const APP = path.join(ROOT, 'js', 'app.js');
const FRIDGE = path.join(ROOT, 'js', 'ui-fridge.js');
const FRIDGE_CSS = path.join(ROOT, 'css', 'ui-fridge.css');

// --- minimal DOM -----------------------------------------------------------

const VOID = new Set(['input', 'br', 'img', 'meta', 'link']);

function camel(name) {
  return name.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
}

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

  // Replacing a node's children detaches the old ones, exactly as in a browser.
  detachChildren() {
    this.children.forEach((c) => { c.parentNode = null; });
    this.children = [];
  }

  get htmlFor() { return this.attributes.for || ''; }
  set htmlFor(value) { this.attributes.for = value; }

  setAttribute(name, value) {
    this.attributes[name] = String(value);
    if (name === 'class') this.className = String(value);
    if (name === 'for') this.attributes.for = String(value);
  }

  getAttribute(name) {
    if (name === 'id') return this.id || null;
    return name in this.attributes ? this.attributes[name] : null;
  }

  hasAttribute(name) {
    return name === 'id' ? !!this.id : name in this.attributes;
  }

  removeAttribute(name) {
    delete this.attributes[name];
    if (name === 'class') this.className = '';
  }

  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }

  replaceChildren(...nodes) {
    this.detachChildren();
    this._text = '';
    nodes.forEach((n) => this.appendChild(n));
  }

  addEventListener(type, fn) {
    (this.listeners[type] = this.listeners[type] || []).push(fn);
  }

  dispatch(type, event) {
    (this.listeners[type] || []).forEach((fn) => fn(event));
  }

  click() {
    this.dispatch('click', { type: 'click' });
  }

  focus() {
    // Strict on purpose: an extra argument would throw here exactly as it
    // does in a browser, so the test cannot mask a real call-site bug.
    const el = this.ownerDocument;
    if (arguments.length !== 0) throw new TypeError('focus() takes no arguments');
    el.activeElement = this;
  }

  getBoundingClientRect() {
    return { width: 0, height: 0, left: 0, top: 0, right: 0, bottom: 0 };
  }

  all() {
    const out = [];
    for (const c of this.children) {
      out.push(c, ...c.all());
    }
    return out;
  }

  descendants(predicate) {
    return this.all().filter(predicate);
  }
}

function documentWith() {
  const app = new Element('main');
  app.id = 'app';
  app.dataset = {};
  const doc = {
    activeElement: null,
    documentElement: new Element('html'),
    // Real elements always know their document; the fake must too, or
    // focus() cannot reach the activeElement.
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
}

// A storage a user restricted: reads work, writes throw, as in private mode.
// Attempts are recorded so a test can prove the app never even tried to
// overwrite a foreign record the store flagged as readonly.
class ReadOnlyStorage extends MemoryStorage {
  setItem(key, value) {
    this.writes.push(key);
    throw new Error('QuotaExceededError');
  }
}

// --- loading the real modules ---------------------------------------------

function timers() {
  let now = 1000;
  let pending = [];
  let seq = 0;
  return {
    now: () => now,
    advance(ms) {
      now += ms;
      const due = pending.filter((t) => t.at <= now).sort((a, b) => a.at - b.at);
      pending = pending.filter((t) => t.at > now);
      due.forEach((t) => t.fn());
    },
    pending: () => pending.length,
    setTimeout(fn, ms) {
      const id = ++seq;
      pending.push({ id, fn, at: now + (ms || 0) });
      return id;
    },
    clearTimeout(id) {
      pending = pending.filter((t) => t.id !== id);
    },
  };
}

function boot({ storage, withStore = true } = {}) {
  const { doc, app } = documentWith();
  const clock = timers();
  const store = storage || new MemoryStorage();
  const errors = [];
  const sandbox = {
    document: doc,
    localStorage: store,
    URLSearchParams,
    Object,
    Array,
    JSON,
    Math,
    String,
    Number,
    Date,
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
  };
  sandbox.window = { location: { search: '?screen=s1' } };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  const run = (file, label) =>
    vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: label });
  if (withStore) {
    run(path.join(ROOT, 'js', 'store.js'), 'js/store.js');
  } else {
    // A store double with the data contract's API (load / save(state) /
    // status) so the shell and the screen see the same shape as the real
    // js/store.js, but this double always reports status 'memory'.
    sandbox.FridgyStore = {
      status: 'memory',
      load: () => ({ schemaVersion: 1, inventory: [], prefs: { diet: '', avoid: [], onboardingDone: false }, cookLog: [] }),
      save: (state) => state,
      reset: () => undefined,
    };
  }
  // index.html loads js/app.js before js/ui-fridge.js, so the shell's first
  // render runs while FridgyUI.s1 does not exist yet. The module re-renders
  // the active screen itself; the fake document has no readyState, so
  // whenReady runs that re-render synchronously here.
  run(APP, 'js/app.js');
  run(FRIDGE, 'js/ui-fridge.js');
  const ctx = sandbox.FridgyApp;
  return { ctx, app, doc, store, clock, sandbox, errors };
}

function q(app, predicate) {
  return app.all().filter(predicate);
}

function inputOf(app) {
  return app.all().find((el) => el.tagName === 'INPUT');
}

function primaryOf(app) {
  return app.all().filter((el) => /\bbtn-primary\b/.test(el.className));
}

function addIngredient(env, text) {
  const input = inputOf(env.app);
  input.value = text;
  input.dispatch('keydown', { key: 'Enter', preventDefault() {} });
}

function visibleText(el) {
  if (el.hidden) return '';
  return el.textContent;
}

// --- criterion 0: focus, label, placeholder -------------------------------

test('criterion 0: on load the input has focus, a visible label and the e.g. eggs placeholder', () => {
  const env = boot();
  const input = inputOf(env.app);
  assert.ok(input, 'S1 has a text input');
  assert.equal(env.doc.activeElement, input, 'the input receives focus on load');
  assert.equal(input.placeholder, 'e.g. eggs');

  const label = env.app.all().find((el) => el.tagName === 'LABEL' && el.attributes.for === input.id);
  assert.ok(label, 'a label is associated with the input');
  assert.equal(label.textContent, 'Ingredient');
  assert.ok(!label.hidden && !/\bsr-only\b/.test(label.className), 'the label is visible, not visually hidden');
  assert.notEqual(label.textContent, input.placeholder, 'the label is not just the placeholder');
});

// --- criterion 1: Enter adds a chip, duplicates are highlighted -----------

test('criterion 1: pressing Enter adds a chip and clears the field', () => {
  const env = boot();
  addIngredient(env, 'eggs');
  const chips = q(env.app, (el) => el.tagName === 'LI' && /\bchip(?:\s|$)/.test(el.className));
  assert.equal(chips.length, 1);
  assert.equal(chips[0].descendants((el) => /\bchip-name\b/.test(el.className))[0].textContent, 'eggs');
  assert.equal(inputOf(env.app).value, '');
  assert.deepEqual(env.ctx.state.inventory.map((i) => i.name), ['eggs']);
});

test('criterion 1: a duplicate (case-insensitive) is not added and the existing chip is highlighted', () => {
  const env = boot();
  addIngredient(env, 'eggs');
  addIngredient(env, 'EGGS');
  const chips = q(env.app, (el) => /\bchip(?:\s|$)/.test(el.className));
  assert.equal(chips.length, 1, 'no second chip');
  assert.ok(chips[0].classList.contains('chip-highlight'), 'existing chip is highlighted');
  assert.equal(env.ctx.state.inventory.length, 1);
  env.clock.advance(1000);
  const after = q(env.app, (el) => /\bchip(?:\s|$)/.test(el.className));
  assert.ok(!after[0].classList.contains('chip-highlight'), 'the highlight clears again');
});

test('criterion 1: the chip appears synchronously (well inside 100 ms)', () => {
  const env = boot();
  addIngredient(env, 'onion');
  // No timer or animation frame was needed for the chip to exist.
  assert.equal(env.clock.pending(), 0);
  assert.equal(q(env.app, (el) => /\bchip(?:\s|$)/.test(el.className)).length, 1);
});

// --- criterion 2: length rule, disabled button with reason ----------------

test('criterion 2: items shorter than 3 characters are rejected with visible text', () => {
  const env = boot();
  addIngredient(env, 'ab');
  assert.deepEqual(env.ctx.state.inventory, []);
  const error = env.app.all().find((el) => /\bfridge-error\b/.test(el.className));
  assert.ok(error && !error.hidden, 'the error is visible');
  assert.equal(error.textContent, 'Use at least 3 letters');
  assert.equal(inputOf(env.app).getAttribute('aria-invalid'), 'true');
  addIngredient(env, 'abc');
  assert.equal(error.hidden, true, 'the error clears once a valid item is added');
});

test('criterion 2: the primary button is disabled below 3 items with the correct Add N more', () => {
  const env = boot();
  const reason = () => env.app.all().find((el) => /\bfridge-hint\b/.test(el.className)).textContent;
  const primary = () => primaryOf(env.app);

  assert.equal(primary().length, 1, 'exactly one primary button');
  assert.equal(primary()[0].textContent, 'What can I cook?');
  assert.equal(primary()[0].disabled, true);
  assert.match(reason(), /^Add 3 more\b/);

  addIngredient(env, 'eggs');
  assert.equal(primary()[0].disabled, true);
  assert.match(reason(), /^Add 2 more\b/);

  addIngredient(env, 'rice');
  assert.match(reason(), /^Add 1 more\b/);

  addIngredient(env, 'onion');
  assert.equal(primary()[0].disabled, false, 'enabled at 3 items');
  assert.match(reason(), /^Ready\b/);

  // Removing an item disables the button again with an updated reason.
  const remove = q(env.app, (el) => /\bchip-remove\b/.test(el.className))[0];
  remove.click();
  assert.equal(primary()[0].disabled, true);
  assert.match(reason(), /^Add 1 more\b/);
});

test('criterion 2: no quantity, expiry or category field exists and just one primary button', () => {
  const env = boot();
  addIngredient(env, 'eggs');
  // UI-007 adds a hidden file input for the photo flow; the "exactly one
  // field" guarantee is about a visible text-entry field, not the hidden
  // file chooser. Exclude the sr-only photo input from that count.
  const inputs = q(env.app, (el) =>
    (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA') &&
    !/\bfridge-photo-input\b/.test(el.className));
  assert.equal(inputs.length, 1, 'one field only');
  const words = `${env.app.textContent} ${env.app.all().map((e) => Object.values(e.attributes).join(' ')).join(' ')}`;
  assert.doesNotMatch(words, /quantity|expiry|expires|category/i);
  assert.equal(primaryOf(env.app).length, 1);
  assert.equal(q(env.app, (el) => /\bbtn-primary\b/.test(el.className) && el !== primaryOf(env.app)[0]).length, 0);
});

test('criterion 2: chip delete targets are real buttons reachable by keyboard', () => {
  const env = boot();
  addIngredient(env, 'eggs');
  const remove = q(env.app, (el) => /\bchip-remove\b/.test(el.className));
  assert.equal(remove.length, 1);
  assert.equal(remove[0].tagName, 'BUTTON', 'a native button is in the tab order');
  assert.equal(remove[0].type, 'button');
  assert.equal(remove[0].getAttribute('aria-label'), 'Remove eggs');
  // Keyboard activation of a native button dispatches click.
  remove[0].click();
  assert.equal(env.ctx.state.inventory.length, 0);
});

test('criterion 2: the inventory survives a reload through the store', () => {
  const storage = new MemoryStorage();
  const first = boot({ storage });
  addIngredient(first, 'eggs');
  addIngredient(first, 'rice');
  addIngredient(first, 'onion');
  assert.ok(storage.getItem('fridgy.v2'), 'state was written to storage');

  const second = boot({ storage });
  const names = q(second.app, (el) => /\bchip-name\b/.test(el.className)).map((el) => el.textContent);
  assert.deepEqual(names, ['eggs', 'rice', 'onion']);
  assert.equal(primaryOf(second.app)[0].disabled, false);
});

test('criterion 2: a readonly record is never overwritten by adding', () => {
  const storage = new ReadOnlyStorage({ 'fridgy.v2': JSON.stringify({ schemaVersion: 99, inventory: [] }) });
  const env = boot({ storage });
  assert.equal(env.sandbox.FridgyStore.status, 'readonly');
  addIngredient(env, 'eggs');
  assert.deepEqual(storage.writes, [], 'no write was attempted against a readonly record');
  assert.equal(storage.getItem('fridgy.v2'), JSON.stringify({ schemaVersion: 99, inventory: [] }));
  assert.deepEqual(env.ctx.state.inventory.map((i) => i.name), ['eggs'], 'the in-memory state stays usable');
});

test('criterion 2: S1 also works without js/store.js (memory status)', () => {
  const env = boot({ withStore: false });
  addIngredient(env, 'eggs');
  assert.equal(env.sandbox.FridgyStore.status, 'memory');
  assert.equal(primaryOf(env.app)[0].disabled, true);
  assert.match(env.app.all().find((el) => /\bfridge-hint\b/.test(el.className)).textContent, /^Add 2 more/);
});

// --- stylesheet contract ---------------------------------------------------

test('criterion 2: ui-fridge.css sizes the chip delete control at 44px from the token', () => {
  const css = fs.readFileSync(FRIDGE_CSS, 'utf8');
  const rule = css.match(/\.chip-remove\s*\{([^}]*)\}/);
  assert.ok(rule, '.chip-remove rule exists');
  assert.match(rule[1], /min-width:\s*var\(--size-touch-min\)/);
  assert.match(rule[1], /min-height:\s*var\(--size-touch-min\)/);
  const chip = css.match(/\.chip\s*\{([^}]*)\}/);
  assert.match(chip[1], /min-height:\s*var\(--size-touch-min\)/);
  for (const m of css.matchAll(/font-size\s*:\s*([^;]+);/g)) {
    for (const px of m[1].matchAll(/(\d+(?:\.\d+)?)px/g)) {
      assert.ok(Number(px[1]) >= 14, `font-size ${m[1].trim()} is below 14px`);
    }
  }
});

// --- headless layout/timing evidence (best effort) ------------------------

function findPlaywrightCore() {
  const candidates = [];
  if (process.env.FRIDGY_PLAYWRIGHT) candidates.push(process.env.FRIDGY_PLAYWRIGHT);
  for (const dir of [path.join(os.homedir(), '.npm', '_npx'), path.join(os.homedir(), '.cache', 'npx')]) {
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
  const js = ['app', 'ui-fridge'].map((n) => `<script src="js/${n}.js"></script>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${css}</head><body><main id="app"></main>${js}</body></html>`;
}

async function withPage(viewport, fn) {
  const { chromium } = require(playwrightCore);
  const browser = await chromium.launch({ executablePath: findChromium() });
  try {
    const page = await browser.newPage({ viewport });
    // request interception would bypass the network for subresources and the
    // shell would never get its scripts; a real listener serves them instead.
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
      const type = file.endsWith('.css') ? 'text/css' : 'text/javascript';
      res.writeHead(200, { 'content-type': type });
      res.end(fs.readFileSync(file));
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const { port } = server.address();
      await page.goto(`http://127.0.0.1:${port}/index.html?screen=s1`, { waitUntil: 'load' });
      await fn(page);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  } finally {
    await browser.close();
  }
}

test('evidence: real S1 in Chromium - focus, 100ms chip, targets at 320px', { skip: !playwrightCore && 'playwright-core not found' }, async () => {
  await withPage({ width: 320, height: 640 }, async (page) => {
    const focusId = await page.evaluate(() => document.activeElement && document.activeElement.id);
    assert.equal(focusId, 'ingredient');

    const ms = await page.evaluate(async () => {
      const field = document.getElementById('ingredient');
      const before = Date.now();
      field.value = 'eggs';
      field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      // Chip exists in the same task; measure the time until it is laid out.
      while (!document.querySelector('.chip-name')) { await new Promise((r) => setTimeout(r, 1)); }
      return Date.now() - before;
    });
    assert.ok(ms <= 100, `chip appeared after ${ms}ms`);

    const sizes = await page.evaluate(() => [...document.querySelectorAll('#app button, #app input')].map((el) => {
      const r = el.getBoundingClientRect();
      return { el: el.className || el.id, w: r.width, h: r.height };
    }));
    for (const s of sizes) {
      assert.ok(s.w >= 44 && s.h >= 44, `${s.el} is ${s.w}x${s.h}`);
    }

    const scroll = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.equal(scroll, 0, 'no horizontal scroll at 320px');
  });
});
