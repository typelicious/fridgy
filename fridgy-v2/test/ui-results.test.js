'use strict';

// UI-004, acceptance criteria 0-6 of lane-ui-004 (indices as in the
// sequence): the filters-hide-everything message, the storage notice,
// opening/returning from S3 and the optional time segment of the state
// line are asserted here one by one.
// The module under test is js/ui-results.js loaded through the real shell
// (js/app.js) into a node:vm context with a minimal DOM and a test-double
// localStorage, next to the real store, catalog, matcher and Preferences
// sheet so the screen paints against real data. Layout-only facts (touch
// size, no horizontal scroll) belong to A11Y-001/UI-001; here size is
// checked as the CSS contract.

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
const RESULTS_CSS = path.join(ROOT, 'css', 'ui-results.css');

const STORAGE_KEY = 'fridgy.v2';
const EMPTY_TEXT = 'Nothing matches yet. Try adding staples like eggs, rice or pasta.';
const HIDDEN_TEXT = 'Your filters hide everything. Change filters.';

// Fridge 1 from CORE-002: its top result is Fridge-Raid Omelette.
const FRIDGE = ['eggs', 'cherry tomatoes', 'onion', 'rice', 'cheddar'];

// --- minimal DOM (the shell contract used by the other screen tests) -------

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

function record({ inventory = [], prefs = {}, cookLog = [] } = {}) {
  return JSON.stringify({
    schemaVersion: 1,
    inventory: inventory.map((name) => ({ name, source: 'manual' })),
    prefs: Object.assign({ diet: '', avoid: [], onboardingDone: true }, prefs),
    cookLog,
  });
}

// Loads the real modules in index.html order into one context. app.js runs
// before the screens, so both screens re-render #app themselves; the fake
// document has no readyState, so that re-render runs synchronously here.
function boot({ storage, withCore = true, withPrefs = true } = {}) {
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
  if (withCore) {
    run(MATCH, 'js/match.js');
    run(CATALOG, 'js/catalog.js');
  }
  run(STORE, 'js/store.js');
  run(APP, 'js/app.js');
  // UI-003 owns the Preferences sheet the state line opens; load it first so
  // ui-results.js finds it, as index.html does.
  if (withPrefs) run(ONBOARDING, 'js/ui-onboarding.js');
  run(RESULTS, 'js/ui-results.js');
  return { ctx: sandbox.FridgyApp, app, doc, store, sandbox };
}

function buttons(app) {
  return app.all().filter((el) => el.tagName === 'BUTTON');
}

function button(app, label) {
  return buttons(app).find((el) => el.textContent.trim() === label);
}

function rows(app) {
  return app.all().filter((el) => /\bresults-row\b/.test(el.className));
}

function stateLineOf(app) {
  return app.all().find((el) => /\bresults-subtitle\b/.test(el.className));
}

// --- criterion 0: name, minutes, have X of Y; no percentage, no Synergy ---

test('criterion 0: each row shows the recipe name, its minutes and "have X of Y"', () => {
  const env = boot({ storage: new MemoryStorage({ [STORAGE_KEY]: record({ inventory: FRIDGE }) }) });
  assert.equal(env.app.dataset.screen, 's2');
  const list = rows(env.app);
  assert.ok(list.length > 0, 'a fridge with matches shows at least one row');

  const catalog = env.sandbox.FridgyCatalog;
  for (const row of list) {
    const id = row.getAttribute('data-recipe-id');
    const recipe = catalog.recipes.find((r) => r.id === id);
    assert.ok(recipe, `row ${id} carries a catalog recipe id`);
    const name = row.all().find((el) => /\bresults-name\b/.test(el.className));
    const meta = row.all().find((el) => /\bresults-meta\b/.test(el.className));
    assert.ok(name && meta, 'the row has a name line and a meta line');
    assert.equal(name.textContent, recipe.name, 'the row shows the catalog name');
    assert.match(meta.textContent, new RegExp(`\\b${recipe.minutes} min\\b`), 'the row shows the minutes');
    assert.match(meta.textContent, /\bhave \d+ of \d+\b/, 'the row shows "have X of Y"');
  }
});

test('criterion 0: "have X of Y" X is the matched count and Y the non-staple total', () => {
  const env = boot({ storage: new MemoryStorage({ [STORAGE_KEY]: record({ inventory: FRIDGE }) }) });
  const core = env.sandbox.FridgyCore;
  const catalog = env.sandbox.FridgyCatalog;
  const ranked = core.rank(env.ctx.state.inventory, env.ctx.state.prefs, catalog);
  const byId = new Map(ranked.map((r) => [r.id, r]));
  for (const row of rows(env.app)) {
    const r = byId.get(row.getAttribute('data-recipe-id'));
    const meta = row.all().find((el) => /\bresults-meta\b/.test(el.className)).textContent;
    const total = r.have.length + r.missing.length;
    assert.match(meta, new RegExp(`have ${r.have.length} of ${total}\\b`),
      `${r.id}: have count equals matched non-staple ingredients`);
  }
});

test('criterion 0: no percentage score and no "Synergy" text anywhere on S2', () => {
  const env = boot({ storage: new MemoryStorage({ [STORAGE_KEY]: record({ inventory: FRIDGE }) }) });
  const text = env.app.textContent;
  assert.doesNotMatch(text, /\d\s*%/, 'no percentage score is shown');
  assert.doesNotMatch(text, /synergy/i, 'the word Synergy never appears');
  for (const row of rows(env.app)) {
    assert.doesNotMatch(row.textContent, /%|synergy/i, 'a row carries no percentage or Synergy');
  }
});

// --- criterion 1: the state line is always visible ----------------------

test('criterion 1: with no filters the line reads "No filters set · change"', () => {
  const env = boot({ storage: new MemoryStorage({ [STORAGE_KEY]: record({ inventory: FRIDGE }) }) });
  const line = stateLineOf(env.app);
  assert.ok(line, 'S2 has a state line');
  assert.equal(line.textContent, 'No filters set \u00b7 change');
});

test('criterion 1: with filters the line names diet and avoid in the style "Vegetarian · no nuts · change"', () => {
  const env = boot({
    storage: new MemoryStorage({
      [STORAGE_KEY]: record({ inventory: FRIDGE, prefs: { diet: 'vegetarian', avoid: ['nuts'] } }),
    }),
  });
  const line = stateLineOf(env.app);
  assert.equal(line.textContent, 'Vegetarian \u00b7 no nuts \u00b7 change');
});

test('criterion 1: the state line stays visible on an empty result list too', () => {
  const env = boot({
    storage: new MemoryStorage({ [STORAGE_KEY]: record({ inventory: ['zucchini'] }) }),
  });
  assert.equal(rows(env.app).length, 0, 'zucchini matches nothing');
  const line = stateLineOf(env.app);
  assert.ok(line, 'the state line is shown even with zero matches');
  assert.equal(line.textContent, 'No filters set \u00b7 change');
});

// --- criterion 2: zero matches message and a button back to S1 ----------

test('criterion 2: zero matches shows the exact hint and one button back to S1', () => {
  const env = boot({
    storage: new MemoryStorage({ [STORAGE_KEY]: record({ inventory: ['zucchini'] }) }),
  });
  const empty = env.app.all().find((el) => /\bresults-empty\b/.test(el.className));
  assert.ok(empty, 'an empty-state paragraph exists');
  assert.equal(empty.textContent, EMPTY_TEXT, 'the hint text is exact');

  const back = env.app.all().find((el) => /\bresults-back\b/.test(el.className));
  assert.ok(back && back.tagName === 'BUTTON', 'the way back is a real button');
  back.click();
  assert.equal(env.app.dataset.screen, 's1', 'the button returns to S1');
});

test('criterion 2: with matches and no filters the empty hint is absent', () => {
  const env = boot({ storage: new MemoryStorage({ [STORAGE_KEY]: record({ inventory: FRIDGE }) }) });
  assert.ok(rows(env.app).length > 0, 'fridge 1 has matches');
  assert.equal(env.app.all().find((el) => /\bresults-empty\b/.test(el.className)), undefined,
    'no zero-match hint is painted over a non-empty list');
});

// --- supporting check shared by criteria 0-2 ------------------------------

test('the state line opens Preferences; Done returns to the S2 list', () => {
  const env = boot({ storage: new MemoryStorage({ [STORAGE_KEY]: record({ inventory: FRIDGE }) }) });
  stateLineOf(env.app).click();
  assert.ok(button(env.app, 'Done'), 'tapping the state line opens the sheet');
  button(env.app, 'Done').click();
  assert.equal(env.app.dataset.screen, 's2', 'closing the sheet returns to S2');
  assert.ok(stateLineOf(env.app), 'the list is painted again with its state line');
});

// --- criterion 3: filters hide everything -------------------------------

test('criterion 3: when prefs hide every match the line is shown with one button to Preferences', () => {
  // Spaghetti alone matches only pasta; a no-gluten filter drops all of it
  // while the fridge itself still matches.
  const filters = { diet: '', avoid: ['gluten'] };
  const setup = boot({ storage: new MemoryStorage() });
  const catalog = setup.sandbox.FridgyCatalog;
  const inv = [{ name: 'spaghetti', source: 'manual' }];
  assert.ok(setup.sandbox.FridgyCore.rank(inv, {}, catalog).length > 0, 'the fridge matches before filtering');
  assert.equal(setup.sandbox.FridgyCore.rank(inv, filters, catalog).length, 0, 'the filter hides every match');

  const env = boot({ storage: new MemoryStorage({ [STORAGE_KEY]: record({ inventory: ['spaghetti'], prefs: filters }) }) });
  assert.equal(rows(env.app).length, 0, 'the filters hide everything');
  const text = env.app.textContent;
  assert.ok(text.includes(HIDDEN_TEXT), 'the hide-everything message is shown');
  assert.ok(!text.includes(EMPTY_TEXT), 'the plain zero-match hint is not shown');

  // Exactly one extra button past the state line, and it opens Preferences.
  const extras = buttons(env.app).filter((el) => el !== stateLineOf(env.app));
  assert.equal(extras.length, 1, 'exactly one button is offered');
  assert.match(extras[0].className, /\bresults-change-filters\b/, 'that button is the one to Preferences');
  extras[0].click();
  assert.ok(button(env.app, 'Done'), 'the Preferences sheet (UI-003) is open');
});

// --- criterion 5: row opens S3, back returns to the same list -----------

test('criterion 5: opening a row navigates to S3 in one click; back returns to the same list', () => {
  const env = boot({ storage: new MemoryStorage({ [STORAGE_KEY]: record({ inventory: FRIDGE }) }) });
  const before = rows(env.app).map((r) => r.getAttribute('data-recipe-id'));
  let openOptions = null;
  // UI-005 owns S3; a stand-in that only keeps the options it is handed.
  env.sandbox.FridgyUI.s3 = (ctx, options) => { openOptions = options; };

  const first = rows(env.app)[0];
  first.click();
  assert.ok(openOptions, 'one click opens S3');
  assert.equal(openOptions.recipe.id, first.getAttribute('data-recipe-id'), 'S3 receives the chosen recipe');

  // S3's back action draws S2 again; the same recipes come back in order.
  openOptions.back();
  assert.equal(env.app.dataset.screen, 's2', 'back lands on S2');
  const after = rows(env.app).map((r) => r.getAttribute('data-recipe-id'));
  assert.deepEqual(after, before, 'the same list is restored');
});

// --- criterion 4: storage that will not keep data says so ----------------

test('criterion 4: a memory or readonly store shows a one-line notice that data will not be kept', () => {
  const noticeOf = (app) => app.all().filter((el) => /\bresults-notice\b/.test(el.className));

  // A throwing storage makes store.status 'memory' at load time.
  const blocked = {
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('blocked'); },
    removeItem() { throw new Error('blocked'); },
  };
  const memory = boot({ storage: blocked });
  assert.equal(memory.sandbox.FridgyStore.status, 'memory');
  assert.equal(memory.app.dataset.screen, 's2');
  const memoryNotice = noticeOf(memory.app);
  assert.equal(memoryNotice.length, 1, 'exactly one notice line for memory');
  assert.match(memoryNotice[0].textContent, /will not be kept/, 'the memory notice says data is not kept');

  const readonly = boot({
    storage: new MemoryStorage({ [STORAGE_KEY]: JSON.stringify({ schemaVersion: 99 }) }),
  });
  assert.equal(readonly.sandbox.FridgyStore.status, 'readonly');
  const readonlyNotice = noticeOf(readonly.app);
  assert.equal(readonlyNotice.length, 1, 'exactly one notice line for readonly');
  assert.match(readonlyNotice[0].textContent, /will not be kept/, 'the readonly notice says data is not kept');

  const ok = boot({ storage: new MemoryStorage({ [STORAGE_KEY]: record({ inventory: FRIDGE }) }) });
  assert.equal(noticeOf(ok.app).length, 0, 'a healthy store shows no notice');
});

// --- criterion 6: optional time segment (UI-006) sits before " · change" --

test('criterion 6: an optional time segment joins the state line before " · change"', () => {
  const noFilters = boot({ storage: new MemoryStorage({ [STORAGE_KEY]: record({ inventory: FRIDGE }) }) });
  noFilters.ctx.root.textContent = '';
  noFilters.sandbox.FridgyUI.s2(noFilters.ctx, { timeLabel: 'up to 30 min' });
  assert.equal(stateLineOf(noFilters.app).textContent, 'No filters set \u00b7 up to 30 min \u00b7 change');

  const filtered = boot({
    storage: new MemoryStorage({
      [STORAGE_KEY]: record({ inventory: FRIDGE, prefs: { diet: 'vegetarian', avoid: ['nuts'] } }),
    }),
  });
  filtered.ctx.root.textContent = '';
  filtered.sandbox.FridgyUI.s2(filtered.ctx, { timeLabel: 'up to 30 min' });
  assert.equal(stateLineOf(filtered.app).textContent, 'Vegetarian \u00b7 no nuts \u00b7 up to 30 min \u00b7 change');
});

test('criterion 6: without a time segment the state line is unchanged', () => {
  for (const options of [undefined, {}, { timeLabel: '' }, { timeLabel: null }]) {
    const env = boot({ storage: new MemoryStorage({ [STORAGE_KEY]: record({ inventory: FRIDGE }) }) });
    env.ctx.root.textContent = '';
    env.sandbox.FridgyUI.s2(env.ctx, options);
    assert.equal(stateLineOf(env.app).textContent, 'No filters set \u00b7 change',
      `no time segment for ${JSON.stringify(options)}`);
  }
});

// --- static checks on the stylesheet ------------------------------------

test('the row and state-line text is never smaller than 14px and rows are 44px targets', () => {
  const css = fs.readFileSync(RESULTS_CSS, 'utf8');
  const sizes = [...css.matchAll(/font-size:\s*(\d+)px/g)].map((m) => Number(m[1]));
  for (const size of sizes) assert.ok(size >= 14, `font-size ${size}px is below 14px`);
  // The globals give every button a 44px minimum; rows and the state line are
  // buttons, so they inherit it. Assert the row does not opt out.
  assert.doesNotMatch(css, /\.results-row[^}]*min-height:\s*0/, 'the row keeps the 44px touch floor');
});
