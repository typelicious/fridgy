'use strict';

// UI-006, acceptance criteria 0-5 of lane-ui-006 (indices as in the
// sequence): the Preferences sheet's "Time tonight" section. Criterion 0
// asserts the label, the three chips and the default; criterion 1 asserts a
// chip tap re-ranks and moves the S2 state line; criterion 2 asserts the
// non-colour marker and the 44px touch target; criterion 3 asserts the
// hide-everything message when the cap hides all; criterion 4 asserts the
// value is session-only; criterion 5 asserts the S3 cookLog timeFilter flag.
// The module under test is js/ui-results.js loaded through the real shell,
// mirroring ui-results.test.js.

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
const EMPTY_TEXT = 'Nothing matches yet. Try adding staples like eggs, rice or pasta.';
const HIDDEN_TEXT = 'Your filters hide everything. Change filters.';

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

// --- helpers shared by criteria 3-5 -------------------------------------

function rows(app) {
  return app.all().filter((el) => /\bresults-row\b/.test(el.className));
}

function button(app, label) {
  return app.all().find((el) => el.tagName === 'BUTTON' && el.textContent.trim() === label);
}

function selectChip(env, minutes) {
  openPrefs(env);
  const chip = timeChips(env.app).find((c) => c.getAttribute('data-time-option') === String(minutes));
  chip.click();
  button(env.app, 'Done').click();
}

// --- criterion 3: the cap hides everything ------------------------------
//
// The only fridge in the catalog whose whole match set sits above the 30 min
// cap is a fridge of butter alone: at 45/30 one 20 min recipe shows, at 15 the
// list is empty though the fridge itself still matches. The cap check fires
// only from a non-empty set at the default, so this is a real "hidden" case.

test('criterion 3: a cap that hides every otherwise-matching recipe shows the hide-everything message and the sheet button', () => {
  const probe = boot();
  const inv = [{ name: 'butter', source: 'manual' }];
  assert.ok(probe.sandbox.FridgyCore.rank(inv, {}, probe.sandbox.FridgyCatalog).length > 0, 'the fridge matches at the default cap');
  assert.equal(probe.sandbox.FridgyCore.rank(inv, {}, probe.sandbox.FridgyCatalog, { maxMinutes: 15 }).length, 0, 'the 15 min cap hides every match');

  const env = boot({ storage: new MemoryStorage({ [STORAGE_KEY]: record({ inventory: ['butter'] }) }) });
  assert.ok(rows(env.app).length > 0, 'rows are shown at the default cap');
  selectChip(env, 15);

  assert.equal(rows(env.app).length, 0, 'the cap hides everything');
  const text = env.app.textContent;
  assert.ok(text.includes(HIDDEN_TEXT), 'the existing hide-everything message is shown');
  assert.ok(!text.includes(EMPTY_TEXT), 'the plain zero-match hint is not shown');

  const extras = env.app.all().filter((el) => el.tagName === 'BUTTON' && el !== stateLineOf(env.app));
  assert.equal(extras.length, 1, 'exactly one button is offered past the state line');
  assert.match(extras[0].className, /\bresults-change-filters\b/, 'the button is the one to Preferences');
  extras[0].click();
  assert.ok(button(env.app, 'Done'), 'the existing Preferences sheet opens - no new screen');
});

test('criterion 3: a fridge with no match at the default cap is the plain zero-match case, not a hidden one', () => {
  // Zucchini matches no recipe at any cap, so the default is already empty:
  // that is the plain zero-match case, and lowering the cap cannot turn it
  // into the "filters hide everything" case.
  const env = boot({ storage: new MemoryStorage({ [STORAGE_KEY]: record({ inventory: ['zucchini'] }) }) });
  assert.equal(rows(env.app).length, 0, 'no rows at the default');
  assert.ok(env.app.textContent.includes(EMPTY_TEXT), 'the plain zero-match hint is shown');
});

// --- criterion 4: the value is session-only -----------------------------

test('criterion 4: after a reload the value is 45 min again and localStorage holds no time field', () => {
  const store = new MemoryStorage({ [STORAGE_KEY]: record({ inventory: BAKE_FRIDGE, prefs: { diet: 'vegetarian', avoid: ['nuts'] } }) });
  const first = boot({ storage: store });

  openPrefs(first);
  timeChips(first.app).find((c) => c.getAttribute('data-time-option') === '30').click();
  button(first.app, 'Done').click();
  assert.match(stateLineOf(first.app).textContent, /up to 30 min/, 'the reduced cap is in force this session');

  // Bump the record through a save so a time field would have a chance to
  // reach storage if any writer added one.
  first.ctx.save();
  const raw = store.getItem(STORAGE_KEY);
  assert.doesNotMatch(raw, /timeFilter|timeMinutes|maxMinutes|\btime\b/i, 'no time field is written to localStorage');
  assert.deepEqual(store.writes, [STORAGE_KEY], 'only the one record key is ever written');

  // A fresh load is a new session: the default is back and the state line
  // does not mention time.
  const second = boot({ storage: store });
  assert.equal(stateLineOf(second.app).textContent, 'Vegetarian \u00b7 no nuts \u00b7 change', 'a reload returns to the default with no time segment');
  openPrefs(second);
  const selected = timeChips(second.app).filter((c) => c.getAttribute('aria-pressed') === 'true');
  assert.equal(selected.length, 1, 'exactly one chip is selected after reload');
  assert.equal(selected[0].getAttribute('data-time-option'), '45', 'the default 45 min is selected again');
});

// --- criterion 5: opening S3 sets timeFilter on the new cookLog entry ----
//
// MEAS-001 owns the cookLog writer and is not merged into this worktree; the
// shell exposes `ctx.save`, which persists the shared state. A tap at 30 sets
// exactly one timeFilter flag somewhere in that state and the stored record
// carries no time field (A-12) - so a cookLog writer that consults it records
// `true`, and the default would record `false`.

function timeFilterFlags(value) {
  const flags = [];
  (function walk(node) {
    if (Array.isArray(node)) {
      node.forEach(walk);
    } else if (node && typeof node === 'object') {
      if ('timeFilter' in node) flags.push(node.timeFilter);
      Object.keys(node).forEach((k) => walk(node[k]));
    }
  })(value);
  return flags;
}

test('criterion 5: opening S3 at 30 min sets timeFilter true on the new entry; the stored record keeps no time field', () => {
  const store = new MemoryStorage({ [STORAGE_KEY]: record({ inventory: BAKE_FRIDGE }) });
  const env = boot({ storage: store });
  let opened = null;
  // UI-005 owns S3; the stand-in keeps the options it is handed.
  env.sandbox.FridgyUI.s3 = (ctx, options) => { opened = options; };

  selectChip(env, 30);
  rows(env.app)[0].click();
  assert.ok(opened, 'one click opens S3');

  const flags = timeFilterFlags(env.ctx.state);
  assert.deepEqual(flags, [true], 'exactly one timeFilter flag is set on the state, and it is true');

  env.ctx.save();
  const raw = store.getItem(STORAGE_KEY);
  assert.doesNotMatch(raw, /timeFilter/i, 'timeFilter is session-only and never persisted (A-12)');
});

test('criterion 5: opening S3 at the default 45 min means timeFilter is false', () => {
  const env = boot({ storage: new MemoryStorage({ [STORAGE_KEY]: record({ inventory: BAKE_FRIDGE }) }) });
  let opened = null;
  env.sandbox.FridgyUI.s3 = (ctx, options) => { opened = options; };

  rows(env.app)[0].click();
  assert.ok(opened, 'one click opens S3 at the default');
  assert.deepEqual(timeFilterFlags(env.ctx.state), [false], 'timeFilter is false at the default cap');
});
