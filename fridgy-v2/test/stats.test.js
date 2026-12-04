'use strict';

// MEAS-002, acceptance criteria 0-2 of lane-meas-002 (indices as in the
// sequence):
//   0. A stats view reachable by the url fragment `#stats` shows the
//      `cookedRate` counts and `Copy my stats`.
//   1. The copied text has exactly the fields of data contract summaryVersion
//      1 and contains no ingredient names, recipe ids, identifiers or time
//      finer than a day (tested by a regex over fixtures).
//   2. `Delete my data` asks for confirmation, then calls `store.reset()`;
//      after it the stats view shows zeros.
//
// js/measure.js is loaded through the real shell (js/app.js) with the real
// store, catalog and screens into a node:vm context with a minimal DOM, like
// cooklog.test.js. `?screen=s3` with `#stats` is the navigation the app makes
// for the fragment; the clipboard is captured so the copied text is the one
// the button hands out.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const JS = (name) => path.join(ROOT, 'js', name);

const STORAGE_KEY = 'fridgy.v2';
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const COPY = 'Copy my stats';
const DELETE = 'Delete my data';
// Data contract summaryVersion 1 (prd.json, MEAS-002 boundaries).
const CONTRACT_BASE = ['summaryVersion', 'appVersion', 'opens', 'yes', 'somethingElse',
  'no', 'notYet', 'unknown', 'windowDays'];
const CONTRACT_OPTIONAL = ['opensWithTimeFilter'];

// --- minimal DOM (the shape the other screen tests hand the shell) -------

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
  set innerHTML(value) {
    throw new Error('innerHTML is never used: stats text goes in as textContent');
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
  insertBefore(child, ref) {
    const index = ref ? this.children.indexOf(ref) : -1;
    child.parentNode = this;
    if (index === -1) this.children.push(child);
    else this.children.splice(index, 0, child);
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
  focus() { if (this.ownerDocument) this.ownerDocument.activeElement = this; }
  select() { if (this.ownerDocument) this.ownerDocument.activeElement = this; }
  all() {
    const out = [];
    for (const c of this.children) out.push(c, ...c.all());
    return out;
  }
}

function documentWith() {
  const app = new Element('main');
  app.id = 'app';
  const body = new Element('body');
  const doc = {
    activeElement: null,
    readyState: 'complete',
    body,
    documentElement: new Element('html'),
    createElement: (tag) => {
      const el = new Element(tag);
      el.ownerDocument = doc;
      return el;
    },
    getElementById: (id) => (id === 'app' ? app : null),
    addEventListener() {},
  };
  app.ownerDocument = doc;
  body.ownerDocument = doc;
  return { doc, app };
}

class MemoryStorage {
  constructor(seed) {
    this.map = new Map(Object.entries(seed || {}));
    this.resets = 0;
  }
  getItem(key) { return this.map.has(key) ? this.map.get(key) : null; }
  setItem(key, value) { this.map.set(key, String(value)); }
  removeItem(key) {
    if (key === STORAGE_KEY) this.resets += 1;
    this.map.delete(key);
  }
  record() {
    const raw = this.getItem(STORAGE_KEY);
    return raw === null ? null : JSON.parse(raw);
  }
}

// A localStorage whose reset() always fails: removeItem throws, so the key is
// still there afterwards and store.reset() can never claim 'ok'.
class StuckStorage extends MemoryStorage {
  removeItem() { throw new Error('storage is read-only'); }
}

function seedRecord({ cookLog = [], inventory = ['eggs', 'tomato'], recognitionStats } = {}) {
  const record = {
    schemaVersion: 1,
    inventory: inventory.map((name) => ({ name, source: 'manual' })),
    prefs: { diet: '', avoid: [], onboardingDone: true },
    cookLog,
  };
  if (recognitionStats) record.recognitionStats = recognitionStats;
  return JSON.stringify(record);
}

// A Date frozen at `at` (ms). Every call to now() in the sandbox returns it.
function frozenDate(at) {
  return new Proxy(Date, {
    apply() { return new Date(at); },
    construct(target, args) { return args.length ? new target(...args) : new Date(at); },
    get(target, key) {
      if (key === 'now') return () => at;
      const value = Reflect.get(target, key);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

// Boots the app on the given storage. `hash` is appended to the url so the
// shell and js/measure.js see the same `#stats` navigation the browser makes.
function boot(storage, now, screen = 's3', hash = '#stats', opts = {}) {
  const { doc, app } = documentWith();
  const clipboard = [];
  const sandbox = {
    document: doc,
    localStorage: storage,
    navigator: {
      clipboard: {
        writeText(text) { clipboard.push(text); return Promise.resolve(); },
      },
    },
    URLSearchParams,
    Object,
    Array,
    JSON,
    Math,
    String,
    Number,
    Date: now ? frozenDate(now) : Date,
    setTimeout,
    clearTimeout,
    console,
  };
  const query = screen ? '?screen=' + screen : '';
  sandbox.window = {
    location: { search: query, hash },
    addEventListener() {},
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  const run = (file) =>
    vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: path.basename(file) });
  run(JS('match.js'));
  run(JS('catalog.js'));
  run(JS('store.js'));
  run(JS('recognize.js'));
  run(JS('app.js'));
  run(JS('ui-fridge.js'));
  run(JS('ui-onboarding.js'));
  run(JS('ui-results.js'));
  run(JS('ui-recipe.js'));
  // The shell's first frame before js/measure.js is loaded, as a real page
  // load sees it (index.html loads measure.js last).
  const firstFrame = { screen: app.dataset.screen, hidden: app.classList.contains('hidden') };
  if (!opts.withoutMeasure) run(JS('measure.js'));
  return {
    firstFrame,
    ctx: sandbox.FridgyApp,
    measure: sandbox.FridgyMeasure,
    store: sandbox.FridgyStore,
    catalog: sandbox.FridgyCatalog,
    app,
    sandbox,
    storage,
    clipboard,
  };
}

function byClass(root, name) {
  return root.all().filter((el) => new RegExp(`\\b${name}\\b`).test(el.className));
}

function button(root, label) {
  return root.all().find((el) => el.tagName === 'BUTTON' && el.textContent.trim() === label);
}

function rowValue(root, label) {
  const row = byClass(root, 'stats-row').find(
    (r) => byClass(r, 'stats-label')[0].textContent.trim() === label,
  );
  return row ? byClass(row, 'stats-value')[0].textContent.trim() : null;
}

// The counts the view shows, read back as numbers.
function viewCounts(root) {
  return {
    opens: Number(rowValue(root, 'Opens')),
    yes: Number(rowValue(root, 'Cooked')),
    somethingElse: Number(rowValue(root, 'Something else')),
    no: Number(rowValue(root, 'No')),
    notYet: Number(rowValue(root, 'Not answered yet')),
    unknown: Number(rowValue(root, 'Unknown')),
  };
}

// A fixture log that fills every cookedRate bucket: the ages, answers and
// ids are the only thing that changes between fixture runs.
function mixedLog(at) {
  return [
    { recipeId: 'eggplant-tomato-bake', openedAt: at - 1 * DAY, answer: 'yes', answeredAt: at - 1 * DAY },
    { recipeId: 'tuna-pasta', openedAt: at - 2 * DAY, answer: 'yes', answeredAt: at - 2 * DAY },
    { recipeId: 'red-lentil-dahl', openedAt: at - 3 * DAY, answer: 'somethingElse', answeredAt: at - 3 * DAY, timeFilter: true },
    { recipeId: 'miso-soup-noodles', openedAt: at - 4 * DAY, answer: 'no', answeredAt: at - 4 * DAY },
    { recipeId: 'hummus-plate', openedAt: at - 6 * DAY, answer: 'unknown', answeredAt: at - 5 * DAY },
    { recipeId: 'black-bean-tacos', openedAt: at - 2 * HOUR, timeFilter: false },
  ];
}

// --- criterion 0: #stats shows the cookedRate counts and `Copy my stats` ---

test('criterion 0: `#stats` opens the stats view instead of S3', () => {
  const at = Date.now();
  const env = boot(new MemoryStorage({ [STORAGE_KEY]: seedRecord({ cookLog: mixedLog(at) }) }), at);
  assert.equal(env.app.dataset.screen, 'stats', 'the fragment routes to the stats view');
  assert.ok(byClass(env.app, 'stats-list')[0], 'the view draws its counts');
  assert.ok(button(env.app, COPY), 'the `Copy my stats` button is on the view');
});

test('criterion 0: a fresh `/#stats` load is the stats view from the first frame', () => {
  const at = Date.now();
  const storage = new MemoryStorage({ [STORAGE_KEY]: seedRecord({ cookLog: mixedLog(at) }) });
  // The shell painted S1 before js/measure.js existed; the frame must already
  // be the (empty, but visible) stats frame, not S1 and not the hidden shell.
  const early = boot(storage, at, null, '#stats', { withoutMeasure: true });
  assert.equal(early.firstFrame.screen, 'stats', 'the shell routes the fragment before measure.js loads');
  assert.equal(early.firstFrame.hidden, false, 'the stats frame is not the hidden empty shell');

  const env = boot(storage, at);
  assert.equal(env.app.dataset.screen, 'stats');
  assert.ok(byClass(env.app, 'stats-list')[0], 'the view draws its counts once loaded');
  assert.ok(button(env.app, COPY), '`Copy my stats` is on the view once loaded');
});

test('criterion 0: the stats view shows exactly the cookedRate counts of its fixtures', () => {
  const at = Date.now();
  const fixtures = [
    [[], { opens: 0, yes: 0, somethingElse: 0, no: 0, notYet: 0, unknown: 0 }],
    [mixedLog(at), { opens: 6, yes: 2, somethingElse: 1, no: 1, notYet: 1, unknown: 1 }],
    [
      [{ recipeId: 'tofu-curry', openedAt: at - 30 * HOUR }],
      { opens: 1, yes: 0, somethingElse: 0, no: 0, notYet: 0, unknown: 1 },
    ],
  ];
  for (const [log, expected] of fixtures) {
    const seed = log.map((entry) => Object.assign({}, entry));
    const env = boot(new MemoryStorage({ [STORAGE_KEY]: seedRecord({ cookLog: seed }) }), at);
    const rate = env.measure.cookedRate(seed, at);
    for (const key of Object.keys(expected)) {
      assert.equal(rate[key], expected[key], `${key} of the fixture log`);
    }
    assert.deepEqual(viewCounts(env.app), expected, `the view shows the counts (${log.length} entries)`);
  }
});

test('criterion 0: `#stats` keeps working after an S3 visit and the tab survives the view', () => {
  const at = Date.now();
  const storage = new MemoryStorage({ [STORAGE_KEY]: seedRecord({ cookLog: mixedLog(at) }) });
  const env = boot(storage, at);
  assert.equal(env.app.dataset.screen, 'stats');
  // The stats view is hidden from the normal flow; the back target is S1.
  const plain = boot(storage, at, 's1', '');
  assert.equal(plain.app.dataset.screen, 's1', 'without the fragment the app opens on S1');
  const s3 = boot(storage, at, 's2', '');
  s3.ctx.navigate('s3');
  assert.equal(s3.app.dataset.screen, 's3', 'S3 still opens as before');
  // The cook log was only read: the stats view did not append an entry.
  assert.equal(env.ctx.state.cookLog.length, mixedLog(at).length, 'the view logs no open');
});

// --- criterion 1: the copied text is exactly summaryVersion 1 -------------

test('criterion 1: `Copy my stats` copies exactly the summaryVersion 1 fields', () => {
  const at = Date.now();
  const env = boot(new MemoryStorage({ [STORAGE_KEY]: seedRecord({ cookLog: mixedLog(at) }) }), at);
  button(env.app, COPY).click();
  assert.equal(env.clipboard.length, 1, 'the button hands the summary to the clipboard');
  const lines = env.clipboard[0].trimEnd().split('\n');
  const keys = lines.map((line) => line.split('\t')[0]);
  // mixedLog carries one time-filtered open, so the optional field rides along.
  assert.deepEqual(keys, CONTRACT_BASE.concat(CONTRACT_OPTIONAL),
    'every contract field, base and optional, in contract order');
  // appVersion is a version string; every other field is a whole number.
  for (const [key, value] of lines.map((line) => line.split('\t'))) {
    if (key === 'appVersion') assert.match(value, /^\d+(\.\d+)*$/);
    else assert.match(value, /^\d+$/, `${key} is a whole number`);
  }
  const copied = Object.fromEntries(lines.map((line) => {
    const [key, value] = line.split('\t');
    return [key, key === 'appVersion' ? value : Number(value)];
  }));
  assert.equal(copied.summaryVersion, 1, 'summaryVersion is 1');
  assert.deepEqual(Object.keys(env.measure.summary(at)).sort(), keys.slice().sort(),
    'the text lists every summary field and nothing more');
  const live = env.measure.summary(at);
  for (const key of keys) assert.equal(copied[key], live[key], `${key} copies its summary value`);
});

test('criterion 1: the optional fields appear only when the data exists, summaryVersion stays 1', () => {
  const at = Date.now();
  const log = mixedLog(at);
  const withStats = boot(new MemoryStorage({
    [STORAGE_KEY]: seedRecord({
      cookLog: log,
      recognitionStats: { shown: 4, removed: 1, manualAdded: 2 },
    }),
  }), at);
  const text = withStats.measure.summaryText(at);
  const keys = text.trimEnd().split('\n').map((line) => line.split('\t')[0]);
  for (const key of CONTRACT_OPTIONAL) assert.ok(keys.includes(key), `${key} is listed`);
  assert.equal(withStats.measure.summary(at).summaryVersion, 1);
  assert.equal(withStats.measure.summary(at).opensWithTimeFilter, 1, 'the one filtered open is counted');
  button(withStats.app, COPY).click();
  assert.equal(withStats.clipboard[0], text, 'the copied text is the summary text');

  const without = boot(new MemoryStorage({ [STORAGE_KEY]: seedRecord({ cookLog: [] }) }), at);
  const plainKeys = without.measure.summaryText(at).trimEnd().split('\n').map((l) => l.split('\t')[0]);
  assert.deepEqual(plainKeys, CONTRACT_BASE, 'with no filters and no photo the base fields only');
});

// Every value the summary may leak is planted in a fixture and then searched
// for in the copied text: a recipe id, an ingredient name, a time filter,
// a clock time, a date and sub-day timestamps.
test('criterion 1: a regex over fixture summaries finds no recipe id, ingredient, time or date', () => {
  const at = new Date('2026-12-05T13:47:32.123Z').getTime();
  const recipes = boot(new MemoryStorage({ [STORAGE_KEY]: seedRecord() }), at).catalog.recipes;
  const ids = recipes.map((r) => r.id);
  const names = recipes.map((r) => r.name);
  const ingredients = [...new Set(recipes.flatMap((r) => r.ingredients.map((i) => i.name)))]
    .filter((name) => name.length >= 3);
  const prefs = recipes.flatMap((r) => [...r.diet, ...r.avoid]);
  const log = [
    { recipeId: ids[0], openedAt: at - 1 * DAY - 7 * HOUR - 13 * 1000, answer: 'yes', answeredAt: at - 1 * DAY, timeFilter: true },
    { recipeId: ids[5], openedAt: at - 3 * HOUR, answer: 'no', answeredAt: at - 2 * HOUR },
    { recipeId: ids[9], openedAt: at - 2 * DAY },
  ];
  const env = boot(new MemoryStorage({
    [STORAGE_KEY]: seedRecord({ cookLog: log, recognitionStats: { shown: 3, removed: 0, manualAdded: 2 } }),
  }), at);
  button(env.app, COPY).click();
  const text = env.clipboard[0];

  for (const id of ids) assert.ok(!text.includes(id), `no recipe id (${id})`);
  for (const name of names) assert.ok(!text.toLowerCase().includes(name.toLowerCase()), `no recipe name (${name})`);
  for (const name of [...ingredients, ...prefs]) {
    assert.doesNotMatch(text, new RegExp(`\\b${name}\\b`, 'i'), `no ingredient or preference (${name})`);
  }
  assert.doesNotMatch(text, /\btimeFilter\b|\btrue\b|\bfalse\b/, 'no filter or boolean value');
  assert.doesNotMatch(text, /\b\d{1,2}:\d{2}\b/, 'no clock time');
  assert.doesNotMatch(text, /\b(19|20)\d{2}[-/.]\d{1,2}[-/.]\d{1,2}\b/, 'no calendar date');
  assert.doesNotMatch(text, /\b(dec|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov)\b/i, 'no month name');
  assert.doesNotMatch(text, /\b\d{10,}\b/, 'no epoch timestamp');
  assert.doesNotMatch(text, /\b[Tt]\d{2}:?\d{2}/, 'no ISO time part');
  // Times may only appear as whole days: the day-based window and nothing finer.
  const dayValues = text.split('\n')
    .filter((line) => /^windowDays\t/.test(line))
    .map((line) => Number(line.split('\t')[1]));
  assert.deepEqual(dayValues, [14], 'the window is whole days');
  // Everything except the version string is a whole number: a fractional
  // window or count would leak a finer-than-day time into the copy.
  const pairs = text.split('\n').filter(Boolean).map((line) => line.split('\t'));
  assert.ok(pairs.length >= 9, 'the counts are in the text');
  for (const [key, value] of pairs) {
    if (key === 'appVersion') continue;
    assert.match(value, /^\d+$/, `${key} is a whole number, got ${value}`);
  }
  assert.ok(!/hour|minute|second|ms\b/i.test(text), 'no finer unit is named');
});

test('criterion 1: the copied text has no identifier, health or photo field', () => {
  const at = Date.now();
  const env = boot(new MemoryStorage({
    [STORAGE_KEY]: seedRecord({ cookLog: mixedLog(at), recognitionStats: { shown: 2, removed: 1, manualAdded: 0 } }),
  }), at);
  const data = env.measure.summary(at);
  // windowDays is the whole-day window. It may not be derived through a
  // floating-point division of the age in ms: that can yield a fractional
  // number (e.g. 12.345), which is time finer than a day.
  const source = fs.readFileSync(JS('measure.js'), 'utf8');
  const windowLine = source.split('\n').find((line) => /^\s*var WINDOW_DAYS\s*=/.test(line));
  assert.ok(windowLine, 'measure.js declares the window');
  assert.ok(!/\//.test(windowLine) || /Math\.(round|floor|ceil|trunc)\(/.test(windowLine),
    'a derived windowDays is rounded to a whole number');
  assert.match(String(data.windowDays), /^\d+$/, 'windowDays is a whole number');
  for (const key of Object.keys(data)) {
    assert.ok(CONTRACT_BASE.includes(key) || CONTRACT_OPTIONAL.includes(key) ||
      /^recognition(Shown|Removed|ManualAdded)$/.test(key), `field ${key} is in the contract`);
    assert.doesNotMatch(key, /id$|uuid|user|session|device|adhd|health|photo|file|image/i, 'no such field');
  }
  assert.equal(typeof data.appVersion, 'string', 'appVersion is the app version, not a device id');
});

// --- criterion 2: delete confirms, resets, shows zeros -------------------

test('criterion 2: `Delete my data` asks first and deletes nothing before the confirmation', () => {
  const at = Date.now();
  const storage = new MemoryStorage({ [STORAGE_KEY]: seedRecord({ cookLog: mixedLog(at) }) });
  const env = boot(storage, at);
  const deletes = [];
  const realReset = env.store.reset;
  env.store.reset = function () {
    deletes.push(Date.now());
    return realReset.apply(this, arguments);
  };

  button(env.app, DELETE).click();
  const confirm = byClass(env.app, 'stats-confirm')[0];
  assert.ok(confirm, 'a confirmation is shown');
  assert.equal(confirm.hidden, false, 'the confirmation is visible');
  assert.equal(byClass(env.app, 'stats-confirm-text')[0].textContent.trim(),
    'Delete everything on this device?', 'it asks in words');
  assert.equal(deletes.length, 0, 'store.reset() was not called yet');
  assert.ok(storage.record().cookLog.length > 0, 'the data is still there');

  button(env.app, 'Keep my data').click();
  assert.equal(confirm.hidden, true, 'Keep my data hides the confirmation');
  assert.equal(deletes.length, 0, 'store.reset() was still not called');
  assert.ok(storage.record().cookLog.length > 0, 'nothing was deleted');
});

test('criterion 2: confirming calls store.reset() once and the stats view shows zeros', () => {
  const at = Date.now();
  const storage = new MemoryStorage({
    [STORAGE_KEY]: seedRecord({
      cookLog: mixedLog(at),
      recognitionStats: { shown: 3, removed: 1, manualAdded: 2 },
    }),
  });
  const env = boot(storage, at);
  const deletes = [];
  const realReset = env.store.reset;
  env.store.reset = function () {
    deletes.push(Date.now());
    return realReset.apply(this, arguments);
  };
  assert.ok(viewCounts(env.app).opens > 0, 'the fixture starts with data');

  button(env.app, DELETE).click();
  button(env.app, 'Delete everything').click();

  assert.equal(deletes.length, 1, 'store.reset() is called exactly once');
  assert.equal(storage.resets, 1, 'the stored record was removed');
  assert.equal(storage.record(), null, 'nothing is left in storage');
  assert.deepEqual(viewCounts(env.app), {
    opens: 0, yes: 0, somethingElse: 0, no: 0, notYet: 0, unknown: 0,
  }, 'every count on the view is zero');
  assert.equal(rowValue(env.app, 'Cooked rate'), 'No opens yet', 'the rate is the empty state');
  assert.equal(env.measure.summary(at).opens, 0, 'the summary counts nothing');
  assert.ok(!('recognitionStats' in env.ctx.state), 'the recognition totals are gone in memory');
  assert.equal(env.ctx.state.inventory.length, 0, 'the inventory is gone too');
  assert.equal(env.app.dataset.screen, 'stats', 'the user stays on the stats view');

  const lines = env.measure.summaryText(at).trimEnd().split('\n');
  const copied = Object.fromEntries(lines.map((line) => {
    const [key, value] = line.split('\t');
    return [key, value];
  }));
  for (const key of ['opens', 'yes', 'somethingElse', 'no', 'notYet', 'unknown']) {
    assert.equal(copied[key], '0', `${key} copies as 0`);
  }
  assert.ok(!('recognitionShown' in copied), 'no recognition field is copied after deletion');
});

test('criterion 2: a failing store.reset() does not claim the data is gone', () => {
  const at = Date.now();
  const storage = new StuckStorage({ [STORAGE_KEY]: seedRecord({ cookLog: mixedLog(at) }) });
  const env = boot(storage, at);
  button(env.app, DELETE).click();
  button(env.app, 'Delete everything').click();
  assert.ok(storage.record(), 'the record is still in storage');
  assert.ok(viewCounts(env.app).opens > 0, 'the view still shows the data it has');
});
