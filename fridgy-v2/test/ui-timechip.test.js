'use strict';

// UI-006, acceptance criteria 0-2 of lane-ui-006 (indices as in the
// sequence): the Preferences sheet's "Time tonight" section. Criterion 0
// asserts the label, the three chips and the default; criterion 1 asserts a
// chip tap re-ranks and moves the S2 state line; criterion 2 asserts the
// non-colour marker and the 44px touch target. The module under test is
// js/ui-results.js loaded through the real shell, mirroring ui-results.test.js.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const APP = path.join(ROOT, 'js', 'app.js');
const STORE = path.join(ROOT, 'js', 'store.js');
const MATCH = path.join(ROOT, 'js', 'match.js');
const CATALOG = path.join(ROOT, 'js', 'catalog.js');
const ONBOARDING = path.join(ROOT, 'js', 'ui-onboarding.js');
const RESULTS = path.join(ROOT, 'js', 'ui-results.js');
const APP_CSS = path.join(ROOT, 'css', 'app.css');

const STORAGE_KEY = 'fridgy.v2';

// Fridge for the re-rank: every non-staple ingredient of eggplant-tomato-bake
// (35 min) is present, so it appears at the 45 min default and drops at 30.
const BAKE_FRIDGE = ['eggplant', 'tomato', 'garlic', 'onion', 'mozzarella', 'basil', 'breadcrumbs'];

// --- minimal DOM (as ui-results.test.js) --------------------------------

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
    const self = this;
    this.dataset = new Proxy({}, {
      get(target, key) { return target[key]; },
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
      contains(name) { return self.className.split(/\s+/).indexOf(name) !== -1; },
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
  all() {
    const out = [];
    for (const c of this.children) out.push(c, ...c.all());
    return out;
  }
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
}

function record({ inventory = [], prefs = {} } = {}) {
  return JSON.stringify({
    schemaVersion: 1,
    inventory: inventory.map((name) => ({ name, source: 'manual' })),
    prefs: Object.assign({ diet: '', avoid: [], onboardingDone: true }, prefs),
    cookLog: [],
  });
}

function boot({ storage } = {}) {
  const { doc, app } = documentWith();
  const store = storage || new MemoryStorage();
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
    setTimeout,
    clearTimeout,
  };
  sandbox.window = { location: { search: '?screen=s2' } };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  const run = (file, label) =>
    vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: label });
  run(MATCH, 'js/match.js');
  run(CATALOG, 'js/catalog.js');
  run(STORE, 'js/store.js');
  run(APP, 'js/app.js');
  run(ONBOARDING, 'js/ui-onboarding.js');
  run(RESULTS, 'js/ui-results.js');
  return { ctx: sandbox.FridgyApp, app, doc, store, sandbox };
}

function stateLineOf(app) {
  return app.all().find((el) => /\bresults-subtitle\b/.test(el.className));
}

function timeChips(app) {
  return app.all().filter((el) => el.getAttribute && el.getAttribute('data-time-option'));
}

function openPrefs(env) {
  stateLineOf(env.app).click();
}

// --- criterion 0: label, three chips, default ---------------------------

test('criterion 0: Preferences shows "Time tonight" and three chips, 45 min selected by default', () => {
  const env = boot({ storage: new MemoryStorage({ [STORAGE_KEY]: record({ inventory: BAKE_FRIDGE }) }) });
  openPrefs(env);

  const headings = env.app.all().filter((el) => el.tagName === 'H2' && el.textContent.trim() === 'Time tonight');
  assert.equal(headings.length, 1, 'exactly one "Time tonight" heading in the sheet');

  const chips = timeChips(env.app);
  assert.deepEqual(
    chips.map((c) => c.getAttribute('data-time-option')).sort((a, b) => Number(a) - Number(b)),
    ['45', '30', '15'].sort((a, b) => Number(a) - Number(b)).map(String),
    'exactly the three options 45, 30 and 15'
  );

  const selected = chips.filter((c) => c.getAttribute('aria-pressed') === 'true');
  assert.equal(selected.length, 1, 'exactly one option is selected');
  assert.equal(selected[0].getAttribute('data-time-option'), '45', '45 min is selected by default');
});

// --- criterion 1: re-rank and state line --------------------------------

test('criterion 1: selecting 30 re-ranks and the S2 state line shows it; the default does not mention time', () => {
  const env = boot({ storage: new MemoryStorage({ [STORAGE_KEY]: record({ inventory: BAKE_FRIDGE, prefs: { diet: 'vegetarian', avoid: ['nuts'] } }) }) });

  // Default: 45 min is in force; no time segment on the state line.
  assert.equal(stateLineOf(env.app).textContent, 'Vegetarian \u00b7 no nuts \u00b7 change');

  // The 35-minute bake is present under the default cap.
  const beforeIds = env.app.all().filter((el) => /\bresults-row\b/.test(el.className)).map((el) => el.getAttribute('data-recipe-id'));
  assert.ok(beforeIds.includes('eggplant-tomato-bake'), 'the 35 min bake ranks at the default cap');

  openPrefs(env);
  const started = Date.now();
  const thirty = timeChips(env.app).find((c) => c.getAttribute('data-time-option') === '30');
  thirty.click();
  // Re-rank is synchronous through FridgyCore.rank in the same tap.
  assert.ok(Date.now() - started < 100, 'the re-rank happens within 100 ms');

  // The sheet stays open with 30 selected; Done returns to S2.
  const done = env.app.all().find((el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'Done');
  assert.ok(done, 'the sheet is still open after the tap');
  done.click();

  assert.equal(stateLineOf(env.app).textContent, 'Vegetarian \u00b7 no nuts \u00b7 up to 30 min \u00b7 change');
  const afterIds = env.app.all().filter((el) => /\bresults-row\b/.test(el.className)).map((el) => el.getAttribute('data-recipe-id'));
  assert.ok(!afterIds.includes('eggplant-tomato-bake'), 'the 35 min bake is dropped at the 30 min cap');
});

// --- criterion 2: non-colour marker and 44px target ---------------------

test('criterion 2: the selected chip is marked without colour and every chip is a 44px target', () => {
  const env = boot({ storage: new MemoryStorage({ [STORAGE_KEY]: record({ inventory: BAKE_FRIDGE }) }) });
  openPrefs(env);

  // The selected chip carries a text check mark, independent of colour.
  const selected = timeChips(env.app).find((c) => c.getAttribute('aria-pressed') === 'true');
  assert.ok(/\u2713/.test(selected.textContent), 'the selected chip carries a check mark');

  const unselected = timeChips(env.app).filter((c) => c.getAttribute('aria-pressed') !== 'true');
  assert.ok(unselected.length > 0, 'there are unselected chips');
  for (const chip of unselected) {
    assert.ok(!/\u2713/.test(chip.textContent), 'an unselected chip has no check mark');
  }

  // Every chip is a button, so the shell's touch floor (44x44) applies; the
  // contract is that no rule undercuts that minimum.
  for (const chip of timeChips(env.app)) {
    assert.equal(chip.tagName, 'BUTTON', 'a time chip is a real button');
  }
  const css = fs.readFileSync(APP_CSS, 'utf8');
  assert.match(css, /--size-touch-min:\s*44px/, 'the 44px token is 44px');
  assert.match(css, /#app\s*:where\([\s\S]*button[\s\S]*\)\s*\{[\s\S]*min-height:\s*var\(--size-touch-min\)/,
    'buttons carry the 44px minimum height');
});
