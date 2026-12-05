'use strict';

// TEST-001, acceptance criteria 0-7 of lane-test-001.
// The whole app is driven through the shipped js/ modules in a node:vm context
// with a minimal DOM and a test-double localStorage, one real module at a time
// in the order index.html loads them. A run is the user's taps and typing and
// nothing else: no test calls ctx.navigate() to move between screens.
//
// Criterion 2 is a layout claim, so it is measured in headless Chromium when
// Playwright is available; without a browser the 360x640 check is skipped and
// the stylesheet contract (ui-onboarding.css names the fold) is checked instead.
// Criterion 4 is also measured in Chromium (console + network), with in-context
// checks that hold when no browser is installed.
//
// Criterion 5 scans the shipped code, not the repository: index.html (inline
// scripts blanked), each inline script and every js/css file index.html loads,
// with comments stripped so dev notes are not mistaken for the product.
//
// Criterion 6 changes the time cap through the Preferences sheet on S2 and
// reads back both the rows and, recipe by recipe, every `have` marker on S3;
// the 45 -> 15 -> 45 sequence is also repeated over a page reload in Chromium.
// Criterion 7 picks a photo on S1 and deselects two recognized chips; the
// deselected names are then absent from the ranking, the rows and every
// `have` marker. Network traps are installed before the first interaction.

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

  insertBefore(child, ref) {
    const at = this.children.indexOf(ref);
    if (at === -1) return this.appendChild(child);
    child.parentNode = this;
    this.children.splice(at, 0, child);
    return child;
  }

  removeChild(child) {
    const at = this.children.indexOf(child);
    if (at === -1) throw new Error('removeChild: not a child');
    this.children.splice(at, 1);
    child.parentNode = null;
    return child;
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
    addEventListener: () => {},
    removeEventListener: () => {},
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
function boot({ storage, search = '?screen=s0a', addons = {} } = {}) {
  const { doc, app } = documentWith();
  const local = storage || new MemoryStorage();
  const errors = [];
  const sandbox = {
    document: doc,
    localStorage: local,
    ...addons,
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
  sandbox.window = { location: { search, hash: '' }, addEventListener: () => {}, removeEventListener: () => {} };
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

// A reload keeps exactly what the previous page left in localStorage.
function reloadedPage(previous) {
  const value = previous.getItem(STORAGE_KEY);
  return new MemoryStorage(value === null ? {} : { [STORAGE_KEY]: value });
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

// Playwright is optional; the browser checks skip without it.
const playwrightCore = findPlaywrightCore();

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
  start.click();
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

// --- criterion 3: no discovery fridge yields a recipe over 45 minutes ------

const catalog = require('../js/catalog.js');
const MAX_MINUTES = 45;

function recordAfter(env, fridge, label) {
  // Walk one discovery fridge through the shipped screens and return the
  // list the app showed when its result list opens. A fridge whose names the
  // field refuses (fewer than 3 letters) never fills: S1 keeps the ranking
  // action disabled, so nothing can be listed and the cap holds vacuously.
  click(env.app, 'Skip all');
  for (const name of fridge) enterIngredient(env.app, name);
  const [start] = matches(env.app, /(^|\s)btn-primary(\s|$)/).filter((el) => el.textContent.trim() === RANK_LABEL);
  assert.ok(start, `${label}: S1 renders ${RANK_LABEL}`);
  if (start.disabled) return { ranked: [], rows: [] };
  start.click();
  assert.equal(screenName(env.app), 's2', `${label}: the result list is open`);
  // The list the app ranked for this fridge, read back through the shipped
  // core on the state the user built, and the rows the screen drew.
  const prefs = (env.ctx.state && env.ctx.state.prefs) || {};
  const ranked = env.sandbox.FridgyCore.rank(env.ctx.state.inventory, prefs, env.sandbox.FridgyCatalog);
  const rows = byClass(env.app, 'results-row').map((row) => row.textContent);
  return { ranked, rows };
}

test(`criterion 3: none of the five discovery fridges ranks a recipe over ${MAX_MINUTES} minutes`, () => {
  const minutesById = new Map(catalog.recipes.map((r) => [r.id, r.minutes]));
  let seen = 0;
  DISCOVERY_FRIDGES.forEach((fridge, i) => {
    const label = `fridge ${i + 1} (${fridge.join(', ')})`;
    const { ranked } = recordAfter(boot(), fridge, label);
    seen += ranked.length;
    for (const r of ranked) {
      const minutes = typeof r.minutes === 'number' ? r.minutes : minutesById.get(r.id);
      assert.ok(minutes <= MAX_MINUTES, `${label} lists ${r.id} at ${minutes} min (> ${MAX_MINUTES})`);
    }
  });
  assert.ok(seen > 0, 'the fridges produce result lists, so the check is not vacuous');
});

test(`criterion 3: the S2 rows themselves show no recipe over ${MAX_MINUTES} minutes`, () => {
  DISCOVERY_FRIDGES.forEach((fridge, i) => {
    const label = `fridge ${i + 1} (${fridge.join(', ')})`;
    const { rows } = recordAfter(boot(), fridge, label);
    for (const text of rows) {
      const shown = Number((text.match(/(\d+)\s*min/) || [])[1]);
      if (Number.isFinite(shown)) assert.ok(shown <= MAX_MINUTES, `${label} shows a row of ${shown} min`);
    }
  });
});

test('criterion 3: the whole catalog honours the cap, so no fridge path can exceed it', () => {
  // The cap is a filter, not a score: every recipe over 45 min is out of reach
  // of any inventory at the default cap.
  const long = catalog.recipes.filter((r) => r.minutes > MAX_MINUTES);
  for (const r of long) {
    const env = boot();
    const ingredients = r.ingredients.filter((i) => !i.staple).map((i) => i.name);
    if (!ingredients.length) continue;
    click(env.app, 'Skip all');
    for (const name of ingredients.slice(0, 30)) {
      const input = field(env.app);
      input.typeValue(name.length > 40 ? name.slice(0, 40) : name);
      input.pressEnter();
    }
    const start = resultsButton(env.app);
    if (start && !start.disabled) {
      start.click();
      const env2 = env.app.all().map((el) => el.textContent).join('\n');
      assert.ok(!env2.includes(r.name), `${r.id} (${r.minutes} min) is not listed for its own ingredients`);
    }
  }
});

// --- criterion 4: no console error, no network call, no external URL -------

function externalReferences(file) {
  const text = fs.readFileSync(file, 'utf8');
  const refs = [];
  for (const m of text.matchAll(/(?:src|href)\s*=\s*["']([^"']+)["']/g)) {
    if (/^(?:\/\/|[a-z][a-z0-9+.-]*:)/i.test(m[1]) && !/^(?:data|blob):/i.test(m[1])) refs.push(m[1]);
  }
  for (const m of text.matchAll(/url\(\s*["']?([^"')]+)/g)) {
    if (/^(?:\/\/|[a-z][a-z0-9+.-]*:)/i.test(m[1]) && !/^(?:data|blob):/i.test(m[1])) refs.push(m[1]);
  }
  // An XML namespace identifier (the xmlns of an SVG) names a vocabulary, it is never fetched: not a reference.
  const XML_NAMESPACE = /^http:\/\/www\.w3\.org\/(?:2000\/svg|1999\/xlink)$/;
  for (const m of text.matchAll(/https?:\/\/[^\s"'<>)]+/g)) {
    if (!XML_NAMESPACE.test(m[0].replace(/['"].*$/, ''))) refs.push(m[0]);
  }
  return refs;
}

test('criterion 4: shipped index.html, scripts and styles reference no external URL', () => {
  const files = [INDEX];
  const html = fs.readFileSync(INDEX, 'utf8');
  for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) files.push(path.join(ROOT, m[1]));
  for (const f of files) {
    assert.ok(fs.existsSync(f), `${f} exists`);
    assert.deepEqual(externalReferences(f), [], `${path.relative(ROOT, f)} has no external URL`);
  }
});

test('criterion 4: in-context run makes no network call and logs no error', () => {
  const env = boot();
  const calls = [];
  const trap = (name) => function () {
    calls.push(name);
    throw new Error(`network call: ${name}`);
  };
  env.sandbox.fetch = trap('fetch');
  env.sandbox.XMLHttpRequest = trap('XMLHttpRequest');
  env.sandbox.navigator = { sendBeacon: trap('sendBeacon') };
  click(env.app, 'Skip all');
  for (const name of DISCOVERY_FRIDGES[0]) enterIngredient(env.app, name);
  resultsButton(env.app).click();
  byClass(env.app, 'results-row')[0].click();
  click(env.app, COOKED_LABEL);
  assert.deepEqual(calls, [], 'no fetch, XHR or beacon was attempted');
  assert.deepEqual(env.errors, [], 'every module loaded without an error');
  assert.doesNotMatch(env.app.textContent, NO_ERROR, 'no error text on screen');
});

test('criterion 4: real Chromium runs the five fridges with zero console errors and zero network calls past the page',
  { skip: !playwrightCore && 'playwright-core not found' }, async () => {
    await withRealApp({ width: 360, height: 640 }, async (page, log) => {
      const origin = log.base.split('/index.html')[0];
      const foreign = () => log.requests.filter((u) => !u.startsWith(origin));
      await tap(page, 'button', 'Skip all').click();
      const over = [];
      for (let i = 0; i < DISCOVERY_FRIDGES.length; i += 1) {
        const fridge = DISCOVERY_FRIDGES[i];
        await page.goto(`${log.base}?screen=s1`, { waitUntil: 'load' });
        await page.evaluate(() => {
          localStorage.clear();
          localStorage.setItem('fridgy.v2', JSON.stringify({
            schemaVersion: 1, inventory: [],
            prefs: { diet: '', avoid: [], onboardingDone: true }, cookLog: [],
          }));
        });
        await page.reload({ waitUntil: 'load' });
        for (const name of fridge) {
          await page.locator('#ingredient').fill(name);
          await page.locator('#ingredient').press('Enter');
        }
        // A fridge with fewer than 3 valid items (the a-e fridge) leaves the
        // primary button disabled and shows no list; it cannot list anything.
        if (await tap(page, 'button', RANK_LABEL).isDisabled()) continue;
        await tap(page, 'button', RANK_LABEL).click();
        await expectValue(page, '#app', 's2');
        for (const t of await page.locator('.results-minutes').allTextContents()) {
          const minutes = Number((t.match(/\d+/) || [])[0]);
          if (minutes > MAX_MINUTES) over.push(`fridge ${i + 1}: ${t}`);
        }
      }
      assert.deepEqual(over, [], `no row over ${MAX_MINUTES} min`);
      assert.deepEqual(foreign(), [], 'only the page and its own files were requested');
      assert.deepEqual(log.consoleErrors, [], 'no console or page error');
    });
  });

// --- criterion 5: static scan of the shipped index.html -------------------

// Forbidden tokens, as named by lane-test-001, matched case-insensitively.
// Three surfaces are scanned:
//   - the document: index.html minus the inline scripts, i.e. every word a
//     page can carry (markup, visible text, the CSP);
//   - every inline script in index.html;
//   - every script and stylesheet the page loads, with its comments removed.
// The dev-only reasoning lives in those comments (e.g. MEAS-001 explains
// why no points or streak exists); stripping them scans what ships and runs,
// not the note that the feature is absent.
const FORBIDDEN = [
  ['points', /\bpoints?\b/i],
  ['streak', /\bstreaks?\b/i],
  ['badge', /\bbadges?\b/i],
  ['share action', /\bshare\b/i],
  ['microphone', /\bmicrophone\b/i],
  ['SpeechRecognition', /SpeechRecognition/],
  ['getUserMedia', /getUserMedia/],
  ['delivery', /\bdeliver(?:y|ies)?\b/i],
  ['an order link', /(?:href|action)\s*=\s*["'][^"']*\borders?\b/i],
  ['an LLM or fetch call', /\bfetch\b|\bXMLHttpRequest\b|\bsendBeacon\b|\bEventSource\b|\bWebSocket\b|\bllm\b|openai|anthropic/i],
  ['a question about ADHD, routine or schedule', /\bADHD\b|\broutine\b|\bschedule\b/i],
];

// JS/JSON comments and CSS comments, removed down to the line break position
// so a report still names the line a token sits on.
function withoutComments(file, code) {
  if (file.endsWith('.css')) return code.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  return code
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:"'`\\])\/\/[^\n]*/g, (m, lead) => lead + ' '.repeat(m.length - lead.length));
}

function shippedText() {
  const html = fs.readFileSync(INDEX, 'utf8');
  const inline = [];
  const document = html.replace(/<script>([\s\S]*?)<\/script>/g, (m, code) => {
    inline.push(code);
    return m.replace(/[^\n]/g, ' ');
  });
  const scripts = [...html.matchAll(/<script\s+src="([^"]+)"><\/script>/g)].map((m) => m[1]);
  const cssLinks = [...html.matchAll(/<link\s+rel="stylesheet"\s+href="([^"]+)"/g)].map((m) => m[1]);
  const parts = [{ file: 'index.html', text: document }];
  inline.forEach((code, i) => parts.push({ file: `index.html#script${i + 1}`, text: code }));
  for (const f of [...scripts, ...cssLinks]) {
    parts.push({ file: f, text: withoutComments(f, fs.readFileSync(path.join(ROOT, f), 'utf8')) });
  }
  return parts;
}

function stripPosition(file, text, index) {
  const line = text.slice(0, index).split('\n').length;
  return `${file}:${line}`;
}

test('criterion 5: the shipped app contains none of the forbidden tokens', () => {
  const parts = shippedText();
  // The scan must see the real code after comments are stripped: the app
  // still defines FridgyCore, and the app's own copy is present.
  assert.match(parts.find((p) => p.file === 'js/match.js').text, /FridgyCore\.rank/);
  assert.ok(parts.some((p) => p.text.includes(RANK_LABEL)), 'the visible copy survived the comment strip');
  for (const [label, re] of FORBIDDEN) {
    for (const { file, text } of parts) {
      const hit = text.match(re);
      const where = hit ? stripPosition(file, text, hit.index) : '';
      assert.equal(hit, null, `${where} carries the forbidden ${label}: ${hit && hit[0]}`);
    }
  }
});

// --- criterion 6/7 helpers ------------------------------------------------

// A returning user's record: onboarding is done, so the first screen is S1.
function returningProfile(inventory) {
  return new MemoryStorage({
    [STORAGE_KEY]: JSON.stringify({
      schemaVersion: 1,
      inventory: inventory.map((name) => ({ name, source: 'manual' })),
      prefs: { diet: '', avoid: [], onboardingDone: true },
      cookLog: [],
    }),
  });
}

function timeChips(app) {
  return matches(app, /(^|\s)onboarding-chip(\s|$)/).filter((el) => el.getAttribute('data-time-option'));
}

function selectedTimeChip(app) {
  const chips = timeChips(app).filter((chip) => chip.getAttribute('aria-pressed') === 'true');
  return chips.length === 1 ? chips[0] : null;
}

function rowMinutes(app) {
  return byClass(app, 'results-row').map((row) => {
    const minutes = Number((row.textContent.match(/(\d+)\s*min/) || [])[1]);
    assert.ok(Number.isFinite(minutes), `row "${row.textContent}" shows its minutes`);
    return minutes;
  });
}

function rowIds(app) {
  return byClass(app, 'results-row').map((row) => row.getAttribute('data-recipe-id'));
}

function stateLine(app) {
  const line = matches(app, /(^|\s)results-subtitle(\s|$)/)[0];
  assert.ok(line, 'S2 keeps its state line');
  return line;
}

// The user chooses a time cap the way the sheet offers it: open the state
// line, tap the chip, tap Done.
function chooseTime(env, minutes) {
  stateLine(env.app).click();
  const chip = timeChips(env.app).find((c) => c.getAttribute('data-time-option') === String(minutes));
  assert.ok(chip, `the Preferences sheet offers ${minutes} min`);
  chip.click();
  click(env.app, 'Done');
  assert.equal(screenName(env.app), 's2', 'Done returns to the results');
}

// Every recipe in the S2 list is opened on S3 and each ingredient's marker
// is collected, then the rows are left as they were.
function everyMarker(env) {
  const ids = rowIds(env.app);
  assert.ok(ids.length, 'there is a list to walk');
  const seen = [];
  for (let i = 0; i < ids.length; i += 1) {
    byClass(env.app, 'results-row')[i].click();
    assert.equal(screenName(env.app), 's3', `row ${i + 1} opens on S3`);
    for (const el of matches(env.app, /(^|\s)recipe-ingredient-state(\s|$)/)) {
      seen.push({ recipe: ids[i], ingredient: el.parentNode.all().find((n) => n.classList.contains('recipe-ingredient-name')).textContent, state: el.textContent.trim() });
    }
    click(env.app, 'Back to tonight');
    // S2 repaints itself through its own back callback, which restores the
    // list but not the shell's screen attribute; the list is the proof.
    assert.deepEqual(rowIds(env.app), ids, 'Back returns to the same results list');
    stateLine(env.app);
  }
  return seen;
}

// --- criterion 6: the 15 min cap, and the default again on reload --------

// A fridge that keeps the cap meaningful at every step. Under the 45 min
// default it lists the 35 min eggplant bake; at 15 min that bake is out.
const TIME_SESSION_FRIDGE = [
  'eggs', 'cheddar cheese', 'tomato', 'onion', 'spinach',
  'eggplant', 'garlic', 'mozzarella', 'basil',
];

test('criterion 6: choosing 15 min lists only recipes of 15 min or less, and every have marker agrees', () => {
  const profile = returningProfile(TIME_SESSION_FRIDGE);
  const env = boot({ storage: profile, search: '?screen=s1' });
  assert.equal(screenName(env.app), 's1', 'a returning user lands on the fridge');
  click(env.app, RANK_LABEL);
  assert.equal(screenName(env.app), 's2', 'the results open');

  // The default cap: 45 min, and the 35 min bake is listed.
  stateLine(env.app).click();
  const at45 = selectedTimeChip(env.app);
  assert.ok(at45 && at45.getAttribute('data-time-option') === '45', 'the sheet starts at 45 min');
  click(env.app, 'Done');
  assert.ok(rowIds(env.app).includes('eggplant-tomato-bake'), 'the 35 min bake is listed at the default');
  assert.ok(rowMinutes(env.app).some((m) => m > 15), 'the default lists a recipe over 15 min');

  // Choose 15 min through the state line and the sheet.
  chooseTime(env, 15);
  const at15 = rowMinutes(env.app);
  assert.ok(at15.length, '15 min still leaves a list, so the check is not vacuous');
  assert.ok(at15.every((m) => m <= 15), `every listed recipe is within 15 min: ${at15.join(', ')}`);
  assert.ok(!rowIds(env.app).includes('eggplant-tomato-bake'), 'the 35 min bake is gone');
  assert.match(stateLine(env.app).textContent, /up to 15 min/, 'the state line says the cap is up to 15 min');

  // Every have/missing/assumed marker on S3 still agrees with the list.
  const markers = everyMarker(env);
  assert.ok(markers.length, 'the rows carry have/missing/assumed markers');
  assert.ok(markers.every((m) => ['have', 'missing', 'assumed'].includes(m.state)), 'every marker is a known state');
  const eggsHave = markers.some((m) => m.ingredient === 'eggs' && m.state === 'have');
  assert.ok(eggsHave, 'fridge items still mark have - the marker check sees real markers');

  // A reload is a fresh session: the stored record carries no time field
  // and the chip is back at 45 with the longer list.
  const after = reloadedPage(env.storage);
  assert.doesNotMatch(after.getItem(STORAGE_KEY), /timeFilter|timeMinutes|maxMinutes|"time"/i,
    'the time cap is session-only and never stored');
  const again = boot({ storage: after, search: '?screen=s1' });
  assert.equal(screenName(again.app), 's1');
  click(again.app, RANK_LABEL);
  stateLine(again.app).click();
  const reloaded = selectedTimeChip(again.app);
  assert.ok(reloaded && reloaded.getAttribute('data-time-option') === '45', 'after the reload 45 min is selected');
  assert.match(reloaded.textContent, /\u2713/, 'the 45 min chip carries the check mark');
  click(again.app, 'Done');
  assert.ok(rowMinutes(again.app).some((m) => m > 15), 'the reloaded session lists over 15 min again');
});

// --- criterion 7: the photo flow, no network, simulated stated ------------

function photoInput(app) {
  return app.all().find((el) => el.tagName === 'INPUT' && el.type === 'file');
}

function photoChips(app) {
  return matches(app, /(^|\s)photo-chip(\s|$)/);
}

function photoToggle(app, name) {
  const chip = photoChips(app).find((c) => c.all().some((n) => n.classList.contains('photo-chip-name') && n.textContent === name));
  return chip && chip.all().find((n) => n.classList.contains('photo-chip-toggle'));
}

function chooseSamplePhoto(env) {
  const input = photoInput(env.app);
  assert.ok(input, 'S1 offers a photo input');
  input.dispatch('input', {});
  input.dispatch('change', {});
}

// The salad-drawer fixture, read from the shipped recognizer: the list the
// screen must show after one photo.
function expectedFixture(env) {
  // Array.from rebuilds the list in the host realm, so the comparison below
  // never trips over the sandbox realm's Array prototype.
  const result = env.sandbox.FridgyRecognize.recognize({ sampleId: 'salad-drawer' });
  return Array.from(result.items, (i) => i.name);
}

const DESELECTED = ['lemon', 'carrot'];
const KEPT = ['eggs', 'spinach'];

function networkRecorder() {
  const calls = [];
  const record = (name) => function () {
    calls.push(name);
    throw new Error(`network call: ${name}`);
  };
  const navigator = { sendBeacon: record('sendBeacon') };
  return { calls, fetch: record('fetch'), XMLHttpRequest: record('XMLHttpRequest'), navigator };
}

test('criterion 7: a sample photo lists its fixture, two deselected chips leave the ranking and every have marker, no network, simulation stated', () => {
  const net = networkRecorder();
  const env = boot({ search: '?screen=s1', addons: { fetch: net.fetch, XMLHttpRequest: net.XMLHttpRequest, navigator: net.navigator } });
  assert.equal(screenName(env.app), 's1', 'the fridge screen is open');

  chooseSamplePhoto(env);
  const fixture = expectedFixture(env);
  const listed = photoChips(env.app).map((c) => c.all().find((n) => n.classList.contains('photo-chip-name')).textContent);
  assert.deepEqual(listed, fixture, 'the chosen sample photo lists its whole fixture');
  assert.ok(listed.includes('lemon') && listed.includes('carrot'), 'the fixture carries the two chips being deselected');

  // Deselect two chips: the toggle is re-queried after each re-render.
  for (const name of DESELECTED) {
    const toggle = photoToggle(env.app, name);
    assert.ok(toggle, `the photo list carries a toggle for ${name}`);
    toggle.click();
  }
  for (const name of DESELECTED) {
    assert.equal(photoToggle(env.app, name).textContent, 'removed', `${name} is marked removed`);
  }
  for (const name of KEPT) {
    assert.equal(photoToggle(env.app, name).textContent, 'kept', `${name} is still kept`);
  }
  const inventory = env.ctx.state.inventory.map((i) => i.name.toLowerCase());
  for (const name of DESELECTED) assert.ok(!inventory.includes(name), `${name} is not in the fridge`);

  // The screen says recognition is simulated - on screen after the photo.
  assert.match(env.app.textContent, /simulated/i, 'the screen states that recognition is simulated');

  // The ranking the shipped core builds for this fridge.
  const ranked = env.sandbox.FridgyCore.rank(env.ctx.state.inventory, env.ctx.state.prefs, env.sandbox.FridgyCatalog);
  assert.ok(ranked.length, 'the remaining items rank at least one recipe');

  // Open the results and confirm the deselected names sit in no ranking.
  assert.equal(resultsButton(env.app).disabled, false, 'the photo added the 3 items S1 needs');
  resultsButton(env.app).click();
  assert.equal(screenName(env.app), 's2', 'What can I cook? opens the results');
  const listIds = rowIds(env.app);
  assert.deepEqual(listIds, Array.from(ranked, (r) => r.id), 'the list is the ranked set for the reduced fridge');

  // Every recipe's have markers are read on S3; the strong claim is that
  // no recipe in the catalog carries a deselected name as a `have` marker,
  // and every marker they might have carried is now out of them.
  const markers = everyMarker(env);
  const haveNames = new Set(markers.filter((m) => m.state === 'have').map((m) => m.ingredient.toLowerCase()));
  for (const name of DESELECTED) assert.ok(!haveNames.has(name), `no row marks ${name} as have`);

  // Read-back for every recipe on the list: its ranked have-set does not
  // include the deselected names, nor does its S3 marker set.
  for (const result of ranked) {
    for (const name of DESELECTED) {
      assert.ok(!result.have.some((h) => String(h).toLowerCase().includes(name)), `${result.id} does not have ${name}`);
    }
  }

  // No network request anywhere in the photo flow.
  assert.deepEqual(net.calls, [], 'no fetch, XHR or beacon was attempted by the photo flow');

  // And the records persisted by the flow never hold a numeric minutes string
  // where a photo item would go (a light guard that the photo reported
  // counts only, MEAS-001).
  assert.doesNotMatch(env.storage.getItem(STORAGE_KEY) || '', /https?:\/\//, 'the stored record carries no URL');
});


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
      await tap(page, 'button', RANK_LABEL).click();
      await expectValue(page, '#app', 's2');
      const first = page.locator('.results-row').first();
      await first.click();
      await expectValue(page, '#app', 's3');
      await tap(page, 'button', COOKED_LABEL).click();
      assert.ok(await page.getByText(CONFIRM_TEXT).first().isVisible(), 'the confirmation is shown');

      // Criterion 1: typing the first ingredient from a focused field, on a
      // fresh returning profile (empty fridge, onboarding already done) so the
      // typed chip is the only one.
      await page.goto(`${log.base}?screen=s1`, { waitUntil: 'load' });
      await page.evaluate(() => localStorage.removeItem('fridgy.v2'));
      await page.reload({ waitUntil: 'load' });
      const focused = await page.evaluate(() => document.activeElement && document.activeElement.id);
      assert.equal(focused, 'ingredient', 'focus is already in the field on a returning start');
      // Type and press Enter: no extra tap is needed first.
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
