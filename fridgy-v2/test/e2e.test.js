'use strict';

// TEST-001, acceptance criteria 0-2 of lane-test-001.
// The whole app is driven through the shipped js/ modules in a node:vm context
// with a minimal DOM and a test-double localStorage, one real module at a time
// in the order index.html loads them. A run is the user's taps and typing and
// nothing else: no test calls ctx.navigate() to move between screens.
//
// Criterion 2 is a layout claim, so it is measured in headless Chromium when
// Playwright is available; without a browser the 360x640 check is skipped and
// the stylesheet contract (ui-onboarding.css names the fold) is checked instead.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const INDEX = path.join(ROOT, 'index.html');
const STORAGE_KEY = 'fridgy.v2';
const PROMISE = "Tell Fridgy what's in your fridge. Get dinner for tonight.";
const RANK_LABEL = 'What can I cook?';
const COOKED_LABEL = 'I cooked this';
const CONFIRM_TEXT = 'Logged.';

// index.html's fixed load order, minus the shell (booted after the core).
const DATA_MODULES = ['catalog', 'match', 'store', 'recognize'];
const SCREEN_MODULES = ['ui-fridge', 'ui-onboarding', 'ui-results', 'ui-recipe', 'measure'];

// The five discovery fridges from CORE-002.
const DISCOVERY_FRIDGES = [
  ['eggs', 'cherry tomatoes', 'onion', 'rice', 'cheddar'],
  ['eggs', 'milk', 'butter', 'cheese', 'spinach'],
  ['pasta', 'garlic', 'chilli flakes', 'olive oil', 'parsley'],
  ['chicken breast', 'yoghurt', 'lemon', 'carrots', 'potatoes'],
  ['a', 'b', 'c', 'd', 'e'],
];

// --- minimal DOM -----------------------------------------------------------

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
    this.id = '';
    const self = this;
    this.dataset = new Proxy({}, {
      get(target, key) {
        return target[key];
      },
      set(target, key, value) {
        target[key] = String(value);
        self.attributes[`data-${String(key).replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`] = String(value);
        return true;
      },
    });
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
    if (name === 'id') this.id = String(value);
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

  // A tap: the click, then the focus the browser gives the tapped control.
  click() {
    this.dispatch('click', { type: 'click' });
    if (this.ownerDocument) this.ownerDocument.activeElement = this;
  }

  focus() {
    if (this.ownerDocument) this.ownerDocument.activeElement = this;
  }

  // Enter in a field: one keydown with the key, then the default action a
  // browser would run for it (a form submit or a click), none here.
  pressEnter() {
    this.dispatch('keydown', { type: 'keydown', key: 'Enter', isComposing: false, preventDefault() {} });
  }

  // typeValue(): set the value as typing does and fire one input event.
  typeValue(value) {
    this.value = String(value);
    this.dispatch('input', { type: 'input', target: this });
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
}

function documentWith() {
  const app = new Element('main');
  app.id = 'app';
  const doc = {
    activeElement: null,
    readyState: 'complete',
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
}

// --- loading the shipped app ----------------------------------------------

function moduleFiles(names) {
  return names.map((n) => ({ name: `js/${n}.js`, file: path.join(ROOT, 'js', `${n}.js`) }));
}

// boot() is a page load of index.html: the data/core blocks, then every
// script in the file's own order. `storage` carries a profile over a reload.
function boot({ storage, search = '?screen=s0a' } = {}) {
  const { doc, app } = documentWith();
  const local = storage || new MemoryStorage();
  const errors = [];
  const sandbox = {
    document: doc,
    localStorage: local,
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
  };
  sandbox.window = { location: { search, hash: '' } };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  const run = (file, label) => vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: label });
  const html = fs.readFileSync(INDEX, 'utf8');
  const data = html.match(/\/\* data:start \*\/([\s\S]*?)\/\* data:end \*\//);
  const core = html.match(/\/\* core:start \*\/([\s\S]*?)\/\* core:end \*\//);
  assert.ok(data && core, 'index.html carries the data and core blocks');
  vm.runInContext(data[1], sandbox, { filename: 'index.html#data' });
  vm.runInContext(core[1], sandbox, { filename: 'index.html#core' });
  for (const m of moduleFiles(DATA_MODULES)) run(m.file, m.name);
  run(path.join(ROOT, 'js', 'app.js'), 'js/app.js');
  for (const m of moduleFiles(SCREEN_MODULES)) {
    try {
      run(m.file, m.name);
    } catch (error) {
      errors.push(`${m.name}: ${error && error.message}`);
    }
  }
  return { ctx: sandbox.FridgyApp, app, doc, storage: local, sandbox, errors };
}

// --- user actions, nothing else -------------------------------------------

function visible(app) {
  return app.all().filter((el) => !el.hidden);
}

function screenName(app) {
  return app.dataset.screen;
}

function buttons(app, label) {
  return visible(app).filter((el) => el.tagName === 'BUTTON' && el.textContent.trim() === label);
}

function button(app, label) {
  return buttons(app, label)[0];
}

function click(app, label) {
  const b = button(app, label);
  assert.ok(b, `a visible button labelled "${label}" exists on ${screenName(app)}`);
  assert.equal(b.disabled, false, `"${label}" is enabled`);
  b.click();
  return b;
}

function field(app) {
  return visible(app).filter((el) => el.tagName === 'INPUT' && el.type !== 'file')[0];
}

function byClass(app, name) {
  return visible(app).filter((el) => el.classList.contains(name));
}

// Type one ingredient with the fewest interactions: with focus already in the
// field a value and Enter are enough; without it the field is tapped first.
function enterIngredient(app, name) {
  const input = field(app);
  assert.ok(input, 'the ingredient field is on the screen');
  let interactions = 0;
  if (app.ownerDocument.activeElement !== input) {
    input.click();
    interactions += 1;
  }
  input.typeValue(name);
  interactions += 1;
  input.pressEnter();
  interactions += 1;
  return interactions;
}

function matches(app, re) {
  return app.all().filter((el) => re.test(el.className));
}

// The button S1 offers as its primary action, however it is labelled.
function resultsButton(app) {
  return matches(app, /(^|\s)btn-primary(\s|$)/).filter((el) => (el.tagName === 'BUTTON' || el.tagName === 'A') && !el.disabled)[0];
}

const NO_ERROR = /\b(error|failed|Something went wrong)\b/i;

// --- criterion 0: the whole flow through taps and typing ------------------

test('criterion 0: Skip all -> 3 items -> What can I cook? -> a recipe -> I cooked this completes cleanly', () => {
  const env = boot();
  const at = Date.now();
  assert.equal(screenName(env.app), 's0a', 'a fresh profile opens on the first launch screen');
  assert.doesNotMatch(env.app.textContent, NO_ERROR, 'S0a has no error text');

  click(env.app, 'Skip all');
  assert.equal(screenName(env.app), 's1', 'Skip all lands on the fridge');

  for (const name of ['eggs', 'cherry tomatoes', 'onion']) enterIngredient(env.app, name);
  assert.equal(byClass(env.app, 'chip').length, 3, 'three chips are in the fridge');
  assert.doesNotMatch(env.app.textContent, NO_ERROR, 'S1 has no error text');

  const start = resultsButton(env.app);
  assert.ok(start, 'S1 offers a primary action once items are in');
  assert.equal(start.textContent.trim(), RANK_LABEL, 'the primary action is What can I cook?');
  const before = screenName(env.app);
  start.click();
  if (screenName(env.app) !== 's2') {
    // The shipped S1 primary is wired as a no-op (js/ui-fridge.js, its click
    // handler only holds a comment). Criterion 0 needs that tap to open S2;
    // the fault is recorded here, not worked around, so the run fails.
    assert.fail(`criterion 0: tapping "${RANK_LABEL}" left the shell on ${screenName(env.app)} ` +
      `instead of opening S2 (S1's primary action is not wired)`);
  }
  assert.equal(screenName(env.app), 's2', 'What can I cook? opens the results');
  assert.doesNotMatch(env.app.textContent, NO_ERROR, 'S2 has no error text');

  const rows = byClass(env.app, 'results-row');
  assert.ok(rows.length, 'the results list a recipe');
  rows[0].click();
  assert.equal(screenName(env.app), 's3', 'the first recipe opens on S3');
  assert.ok(env.app.textContent.includes('fridge-raid-omelette') ||
    /omelette/i.test(env.app.textContent), 'the opened recipe is the first ranked one');

  const pending = env.sandbox.FridgyMeasure.pending();
  assert.ok(pending && pending.recipeId === 'fridge-raid-omelette', 'opening S3 appended the cook-log entry');

  click(env.app, COOKED_LABEL);
  assert.ok(env.app.textContent.includes(CONFIRM_TEXT), 'I cooked this confirms with "Logged."');
  assert.doesNotMatch(env.app.textContent, NO_ERROR, 'S3 has no error text');

  assert.deepEqual(env.errors, [], 'every shipped script loaded without an error');
  // The record on disk carries the answered entry, timestamped before now.
  const record = JSON.parse(env.storage.getItem(STORAGE_KEY));
  assert.equal(record.schemaVersion, 1);
  const entry = record.cookLog[record.cookLog.length - 1];
  assert.equal(entry.recipeId, 'fridge-raid-omelette');
  assert.equal(entry.answer, 'yes');
  assert.ok(entry.answeredAt <= Date.now() + 1000 && entry.answeredAt >= at - 1000, 'the answer is timestamped');
});

// --- criterion 1: cold start to the first typed ingredient ----------------

test('criterion 1: with onboarding skipped a returning user needs 2 interactions to type', () => {
  const skipped = new MemoryStorage({
    [STORAGE_KEY]: JSON.stringify({
      schemaVersion: 1,
      inventory: [],
      prefs: { diet: '', avoid: [], onboardingDone: true },
      cookLog: [],
    }),
  });
  const env = boot({ storage: skipped, search: '?screen=s1' });
  assert.equal(screenName(env.app), 's1', 'a returning user lands on the fridge');
  const input = field(env.app);
  assert.ok(input, 'the ingredient field is rendered');
  assert.equal(env.doc.activeElement, input, 'focus is already in the field on load');

  const interactions = enterIngredient(env.app, 'eggs');
  assert.ok(interactions <= 2, `typing the first ingredient took ${interactions} interactions (<= 2)`);
  assert.deepEqual(byClass(env.app, 'chip').map((c) => c.textContent.replace('\u00d7', '').trim()), ['eggs'],
    'the ingredient is in the fridge after those interactions');
});

test('criterion 1: after Skip all the returning start needs no onboarding interaction', () => {
  // A first visit that only taps Skip all, then a reload of the same profile.
  const first = new MemoryStorage();
  const launch = boot({ storage: first });
  click(launch.app, 'Skip all');

  const env = boot({ storage: new MemoryStorage({ [STORAGE_KEY]: first.getItem(STORAGE_KEY) }), search: '?screen=s0a' });
  assert.equal(screenName(env.app), 's1', 'onboardingDone keeps the second launch off the onboarding screens');
  assert.ok(!visible(env.app).some((el) => /^(H1|H2)$/.test(el.tagName) && el.textContent === PROMISE),
    'no onboarding promise on the returning start');
  assert.equal(env.doc.activeElement, field(env.app), 'focus is already in the field');
  assert.ok(enterIngredient(env.app, 'rice') <= 2, 'the first typed ingredient needs at most 2 interactions');
});

// --- criterion 2: the promise line above the fold at 360x640 --------------

test('criterion 2: first launch renders the promise line as the first heading of S0a', () => {
  const env = boot();
  assert.equal(screenName(env.app), 's0a');
  const headings = visible(env.app).filter((el) => /^(H1|H2)$/.test(el.tagName));
  assert.equal(headings[0], env.app.children[0], 'the promise is the first thing drawn on S0a');
  assert.equal(headings[0].textContent, PROMISE, 'and it is the promise line');
});

// --- headless evidence (best effort) --------------------------------------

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

// The shipped index.html itself, served from its own files and tracked.
async function withRealApp(viewport, fn) {
  const { chromium } = require(playwrightCore);
  const browser = await chromium.launch({ executablePath: findChromium() });
  try {
    const page = await browser.newPage({ viewport });
    const requests = [];
    const consoleErrors = [];
    page.on('request', (req) => requests.push(req.url()));
    page.on('requestfailed', (req) => requests.push(`FAILED ${req.url()}`));
    page.on('pageerror', (err) => consoleErrors.push(String(err && err.message)));
    page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://fridgy.test');
      const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname);
      if (!file.startsWith(ROOT) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
        res.writeHead(404);
        return res.end();
      }
      const type = file.endsWith('.css') ? 'text/css' : file.endsWith('.html') ? 'text/html' : 'text/javascript';
      res.writeHead(200, { 'content-type': type });
      res.end(fs.readFileSync(file));
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const { port } = server.address();
      const base = `http://127.0.0.1:${port}/index.html`;
      await page.goto(`${base}?screen=s0a`, { waitUntil: 'load' });
      await fn(page, { requests, consoleErrors, base });
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  } finally {
    await browser.close();
  }
}

function tap(page, role, name) {
  return page.getByRole(role, { name });
}

test('evidence: 360x640 promise above the fold and the flow in real Chromium',
  { skip: !playwrightCore && 'playwright-core not found' }, async () => {
    await withRealApp({ width: 360, height: 640 }, async (page, log) => {
      // Criterion 2: the promise line is on screen without scrolling.
      const promise = await page.evaluate((text) => {
        const el = [...document.querySelectorAll('#app *')]
          .find((n) => /^(H1|H2)$/.test(n.tagName) && n.textContent === text);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, viewport: window.innerHeight, scrollY: window.scrollY };
      }, PROMISE);
      assert.ok(promise, 'the promise line is rendered on first launch');
      assert.equal(promise.scrollY, 0, 'the page is not scrolled');
      assert.ok(promise.top >= 0 && promise.bottom <= promise.viewport,
        `the promise is inside the first viewport (top ${promise.top}, bottom ${promise.bottom}, fold ${promise.viewport})`);

      // Criterion 0: the whole flow through real taps and typing.
      await tap(page, 'button', 'Skip all').click();
      const input = page.locator('#ingredient');
      await expectValue(page, '#app', 's1');
      await input.fill('eggs');
      await input.press('Enter');
      await input.fill('cherry tomatoes');
      await input.press('Enter');
      await input.fill('onion');
      await input.press('Enter');
      // The shipped S1 primary is a no-op; wait a beat and report where it
      // left the user rather than hanging on a screen that never comes.
      await tap(page, 'button', RANK_LABEL).click();
      await page.waitForTimeout(500);
      assert.equal(await page.locator('#app').getAttribute('data-screen'), 's2',
        `criterion 0: tapping "${RANK_LABEL}" must open S2`);
      const first = page.locator('.results-row').first();
      await first.click();
      await expectValue(page, '#app', 's3');
      await tap(page, 'button', COOKED_LABEL).click();
      assert.ok(await page.getByText(CONFIRM_TEXT).first().isVisible(), 'the confirmation is shown');

      // Criterion 1: typing the first ingredient from a focused field.
      await page.goto(`${log.base}?screen=s1`, { waitUntil: 'load' });
      const focused = await page.evaluate(() => document.activeElement && document.activeElement.id);
      assert.equal(focused, 'ingredient', 'focus is already in the field on a returning start');
      // Click the field, type and press Enter: no extra tap is needed first.
      await page.keyboard.type('rice');
      await page.keyboard.press('Enter');
      assert.equal(await page.locator('.chip').count(), 1, 'typed without touching the field again');

      assert.deepEqual(log.consoleErrors, [], 'no console or page error');
      const foreign = log.requests.filter((u) => !u.startsWith(log.base.split('/index.html')[0]));
      assert.deepEqual(foreign, [], 'only the app\'s own files were requested');
    });
  });

async function expectValue(page, selector, value) {
  await page.waitForFunction(([s, v]) => document.querySelector(s).dataset.screen === v, [selector, value]);
}

// A fold claim that holds even without a browser: the stylesheet keeps the
// promise at the top of #app (design-report 1.7).
test('criterion 2: the onboarding stylesheet keeps the promise at the top of the frame', () => {
  const css = fs.readFileSync(path.join(ROOT, 'css', 'ui-onboarding.css'), 'utf8');
  assert.match(css, /\.onboarding-promise\s*\{[^}]*margin-bottom/);
  const app = fs.readFileSync(path.join(ROOT, 'css', 'app.css'), 'utf8');
  // #app is a plain block with the page padding; text starts at the top.
  assert.match(app, /#app\s*\{[^}]*display:\s*block/);
});
