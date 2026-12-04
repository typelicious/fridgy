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
//   3. A test intercepting `fetch`, `XMLHttpRequest`, `sendBeacon` and image
//      loads shows zero network requests across a full session; the CSP
//      blocks `connect-src`.
//   4. One plain-language privacy sentence is visible in the app:
//      `Everything stays on this device unless you copy it.`
//   5. The summary may carry the additive optional fields
//      `opensWithTimeFilter` and `summaryVersion` stays 1; it contains no
//      ingredient, recipe id, preference value (diet or avoid) or
//      health-related field.
//   6. No health data exists to export: no storage key or summary field
//      relates to ADHD or any health condition.
//   7. The stats export contains the `recognitionStats` totals as optional
//      fields (`summaryVersion` stays 1); `Delete all data` removes them; a
//      scan of the export finds no photo, file name or image data.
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
// The additive fields of criteria 5 and 7, beyond the criterion 1 contract.
const RECOGNITION_OPTIONAL = ['recognitionShown', 'recognitionRemoved', 'recognitionManualAdded'];
const ALL_OPTIONAL = CONTRACT_OPTIONAL.concat(RECOGNITION_OPTIONAL);
const INDEX = path.join(ROOT, 'index.html');
// The modules index.html loads, in load order.
const MODULES = ['catalog.js', 'match.js', 'store.js', 'recognize.js', 'app.js',
  'ui-fridge.js', 'ui-onboarding.js', 'ui-results.js', 'ui-recipe.js', 'measure.js'];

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
  // Every outbound channel and every image load is spied on (criterion 3):
  // a call is recorded, never silently let through.
  const net = [];
  const nav = {
    clipboard: {
      writeText(text) { clipboard.push(text); return Promise.resolve(); },
    },
    sendBeacon(...args) { net.push(['sendBeacon', args]); return true; },
  };
  const sandbox = {
    document: doc,
    localStorage: storage,
    navigator: nav,
    fetch(...args) { net.push(['fetch', args]); return Promise.reject(new Error('no network')); },
    XMLHttpRequest: function () { net.push(['XMLHttpRequest', []]); },
    Image: function () { net.push(['Image', []]); },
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
    fetch: sandbox.fetch,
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
    net,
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
    assert.ok(CONTRACT_BASE.includes(key) || ALL_OPTIONAL.includes(key),
      `field ${key} is in the contract`);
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

// --- criterion 3: zero network requests, CSP blocks connect-src -----------

// The CSS links and scripts index.html carries, read from the file itself.
function assetRefs(file) {
  const html = fs.readFileSync(file, 'utf8');
  return {
    scripts: [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]),
    styles: [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)].map((m) => m[1]),
  };
}

test('criterion 3: the shipped CSP blocks connect-src', () => {
  const html = fs.readFileSync(INDEX, 'utf8');
  // A meta CSP delivered through http-equiv is honoured by browsers.
  const csp = html.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i);
  assert.ok(csp, 'fridgy-v2/index.html has a CSP meta tag');
  const directive = csp[1].match(/(?:^|;)\s*connect-src\s+([^;]+)/);
  assert.ok(directive, 'the CSP names connect-src');
  assert.equal(directive[1].trim(), "'none'", 'connect-src is none');
  assert.doesNotMatch(csp[1], /unsafe-eval/, 'no unsafe-eval');
});

test('criterion 3: zero network requests across a full session', () => {
  const at = Date.now();
  const storage = new MemoryStorage({
    [STORAGE_KEY]: seedRecord({
      cookLog: [
        { recipeId: 'eggplant-tomato-bake', openedAt: at - HOUR },
        ...mixedLog(at),
      ],
      recognitionStats: { shown: 4, removed: 1, manualAdded: 2 },
    }),
  });
  const env = boot(storage, at, 's1', '');
  assert.equal(env.app.dataset.screen, 's1', 'the session starts on S1');

  // S1: the next-visit card, an answer, typing an ingredient, ranking.
  const card = byClass(env.app, 'cook-prompt')[0];
  assert.ok(card, 'the next-visit card is shown');
  button(card, 'Yes').click();
  const add = button(env.app, 'Add');
  if (add) add.click();
  const rank = button(env.app, 'What can I cook?');
  if (rank) rank.click();

  // S2 -> S3 -> `I cooked this`, the photo flow and the stats view.
  env.ctx.navigate('s2');
  const row = byClass(env.app, 'results-row')[0];
  assert.ok(row, 'S2 lists a recipe');
  row.click();
  assert.equal(env.app.dataset.screen, 's3', 'the row opens S3');
  button(env.app, 'I cooked this').click();
  env.ctx.navigate('s1');

  // stats: another boot on the same storage, as the fragment load the user
  // opens; copy and delete run through it.
  const stats = boot(storage, at);
  assert.equal(stats.app.dataset.screen, 'stats');
  button(stats.app, COPY).click();
  button(stats.app, DELETE).click();
  button(stats.app, 'Delete everything').click();

  assert.deepEqual(env.net, [], 'the flow issued no network request');
  assert.deepEqual(stats.net, [], 'the stats view issued no network request');

  // No module the page ships reaches for the network by code either.
  for (const name of MODULES) {
    const source = fs.readFileSync(JS(name), 'utf8');
    for (const token of ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'new Image', 'WebSocket',
      'EventSource', 'navigator.connection.send']) {
      assert.ok(!source.includes(token), `js/${name} does not use ${token}`);
    }
  }
});

// --- criterion 4: the privacy sentence -----------------------------------

test('criterion 4: the privacy sentence is visible in the app', () => {
  const at = Date.now();
  const env = boot(new MemoryStorage({ [STORAGE_KEY]: seedRecord({ cookLog: mixedLog(at) }) }), at);
  const privacy = byClass(env.app, 'stats-privacy')[0];
  assert.ok(privacy, 'the sentence is drawn on the stats view');
  assert.equal(privacy.textContent.trim(),
    'Everything stays on this device unless you copy it.', 'exact wording');
  assert.equal(env.measure.privacyLine,
    'Everything stays on this device unless you copy it.', 'the module exports the same line');
});

// --- criterion 5: additive optional fields, nothing personal -------------

test('criterion 5: opensWithTimeFilter is additive and summaryVersion stays 1', () => {
  const at = Date.now();
  const log = [
    { recipeId: 'tofu-curry', openedAt: at - 5 * HOUR, answer: 'yes', answeredAt: at - 5 * HOUR, timeFilter: true },
    { recipeId: 'miso-soup-noodles', openedAt: at - 4 * HOUR, answer: 'yes', answeredAt: at - 4 * HOUR, timeFilter: false },
    { recipeId: 'hummus-plate', openedAt: at - 3 * HOUR, answer: 'no', answeredAt: at - 3 * HOUR },
  ];
  const env = boot(new MemoryStorage({ [STORAGE_KEY]: seedRecord({ cookLog: log }) }), at);
  const data = env.measure.summary(at);
  assert.equal(data.opensWithTimeFilter, 1, 'only entries with timeFilter true are counted');
  assert.equal(data.summaryVersion, 1, 'summaryVersion stays 1');
  const base = {};
  for (const key of CONTRACT_BASE) base[key] = data[key];
  assert.deepEqual(Object.keys(data).sort(), CONTRACT_BASE.concat(['opensWithTimeFilter']).sort(),
    'time filter is the only additive field here; nothing personal rides along');

  // A stored record carrying preferences and a schema field is aggregated to
  // counts only: the summary never hands a preference value back.
  const seeded = {
    schemaVersion: 1,
    inventory: [{ name: 'cherry tomatoes', source: 'manual' }],
    prefs: { diet: 'vegan', avoid: ['nuts'], onboardingDone: true },
    cookLog: log,
  };
  const withPrefs = boot(new MemoryStorage({ [STORAGE_KEY]: JSON.stringify(seeded) }), at);
  const text = withPrefs.measure.summaryText(at);
  assert.equal(withPrefs.measure.summary(at).summaryVersion, 1);
  assert.doesNotMatch(text, /\bvegan\b|\bnuts\b/, 'no diet or avoid value in the text');
  assert.doesNotMatch(text, /\bprefs?\b|\bavoid\b|\bdiet\b/i, 'no preference field in the text');
  assert.doesNotMatch(text, /schemaVersion|inventory|source|manual/i, 'no state field in the text');
});

test('criterion 5: every summary field is in the contract and none is personal', () => {
  const at = Date.now();
  const env = boot(new MemoryStorage({
    [STORAGE_KEY]: seedRecord({
      cookLog: mixedLog(at),
      recognitionStats: { shown: 3, removed: 1, manualAdded: 2 },
    }),
  }), at);
  const data = env.measure.summary(at);
  const allowed = CONTRACT_BASE.concat(ALL_OPTIONAL);
  for (const key of Object.keys(data)) {
    assert.ok(allowed.includes(key), `${key} is a contract field`);
    assert.doesNotMatch(key,
      /ingredient|recipe|prefs?|diet|avoid|health|adhd|nutri|age|sex|user|device|photo|file|image|uuid/i,
      `${key} is not personal`);
  }
  const text = env.measure.summaryText(at);
  const keys = text.trimEnd().split('\n').map((line) => line.split('\t')[0]);
  for (const key of keys) assert.ok(allowed.includes(key), `copied ${key} is a contract field`);
});

// --- criterion 6: no health data by design -------------------------------

// Every string literal the shipped modules hold, and every `.v2` storage
// key. A health question would have to be in one of them.
function staticStrings() {
  const out = [];
  for (const name of MODULES) {
    const source = fs.readFileSync(JS(name), 'utf8');
    for (const m of source.matchAll(/'([^'\\\n]{2,})'|"([^"\\\n]{2,})"/g)) {
      out.push(m[1] || m[2]);
    }
    for (const m of source.matchAll(/['"]([a-z0-9._-]+)\.v\d+['"]/gi)) out.push(m[1] + '.v' + m[0].match(/\d+/)[0]);
  }
  return out;
}

const HEALTH = /\badhd\b|\bhealth\b|\bdiagnos|\bmedicat|\bmedication\b|\billness\b|\bdisabilit|\btherapy\b|\bsymptom|\ballerg(?:y|ies)\b/i;

test('criterion 6: no storage key or summary field relates to a health condition', () => {
  const strings = staticStrings();
  for (const s of strings) assert.doesNotMatch(s, HEALTH, `no health string: ${s}`);
  const keys = [...new Set(strings.filter((s) => /\.v\d+$/.test(s)))];
  assert.deepEqual(keys, ['fridgy.v2'], 'the app stores under one key, fridgy.v2');
  const data = Object.keys(summaryOf().data);
  for (const key of data) assert.doesNotMatch(key, HEALTH, `${key} is not health related`);
  const text = summaryOf().text;
  assert.doesNotMatch(text, HEALTH, 'the export names no health condition');
});

function summaryOf() {
  const at = new Date('2026-12-05T13:47:32.123Z').getTime();
  const env = boot(new MemoryStorage({
    [STORAGE_KEY]: seedRecord({ cookLog: mixedLog(at), recognitionStats: { shown: 1, removed: 0, manualAdded: 1 } }),
  }), at);
  return { data: env.measure.summary(at), text: env.measure.summaryText(at) };
}

// --- criterion 7: recognition totals in the export -----------------------

test('criterion 7: the export carries the recognition totals as optional fields', () => {
  const at = Date.now();
  const without = boot(new MemoryStorage({ [STORAGE_KEY]: seedRecord({ cookLog: mixedLog(at) }) }), at);
  const plain = without.measure.summary(at);
  for (const key of ['recognitionShown', 'recognitionRemoved', 'recognitionManualAdded']) {
    assert.ok(!(key in plain), `${key} is absent when there is no photo data`);
  }
  assert.equal(plain.summaryVersion, 1);

  const env = boot(new MemoryStorage({
    [STORAGE_KEY]: seedRecord({
      cookLog: mixedLog(at),
      recognitionStats: { shown: 4, removed: 1, manualAdded: 2 },
    }),
  }), at);
  const data = env.measure.summary(at);
  assert.equal(data.recognitionShown, 4);
  assert.equal(data.recognitionRemoved, 1);
  assert.equal(data.recognitionManualAdded, 2);
  assert.equal(data.summaryVersion, 1, 'summaryVersion stays 1 with the recognition fields');
  const pairs = Object.fromEntries(env.measure.summaryText(at).trimEnd().split('\n')
    .map((line) => line.split('\t')));
  assert.equal(pairs.recognitionShown, '4');
  assert.equal(pairs.recognitionRemoved, '1');
  assert.equal(pairs.recognitionManualAdded, '2');
});

test('criterion 7: `Delete everything` removes the recognition totals', () => {
  const at = Date.now();
  const storage = new MemoryStorage({
    [STORAGE_KEY]: seedRecord({
      cookLog: mixedLog(at),
      recognitionStats: { shown: 4, removed: 1, manualAdded: 2 },
    }),
  });
  const env = boot(storage, at);
  assert.equal(env.measure.summary(at).recognitionShown, 4, 'the fixture starts with totals');
  button(env.app, DELETE).click();
  button(env.app, 'Delete everything').click();
  assert.equal(storage.record(), null, 'the record is gone');
  assert.ok(!('recognitionStats' in env.ctx.state), 'the totals are gone in memory');
  const data = env.measure.summary(at);
  for (const key of ['recognitionShown', 'recognitionRemoved', 'recognitionManualAdded']) {
    assert.ok(!(key in data), `${key} is no longer exported`);
  }
});

test('criterion 7: the export holds no photo, file name or image data', () => {
  const at = Date.now();
  // A record written by the photo flow as it is stored: counts only. The
  // test plants a hostile field next to them and checks it never surfaces.
  const record = {
    schemaVersion: 1,
    inventory: [
      { name: 'eggs', source: 'photo-sim' },
      { name: 'tomato', source: 'manual' },
    ],
    prefs: { diet: '', avoid: [], onboardingDone: true },
    cookLog: mixedLog(at),
    recognitionStats: { shown: 4, removed: 1, manualAdded: 2 },
    photo: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg',
    fileName: 'fridge-2026.jpeg',
    imageData: [137, 80, 78, 71],
  };
  const env = boot(new MemoryStorage({ [STORAGE_KEY]: JSON.stringify(record) }), at);
  button(env.app, COPY).click();
  const text = env.clipboard[0];
  assert.doesNotMatch(text, /data:image|base64|iVBOR|\.jpe?g|\.png|fridge-2026/i, 'no image bytes or file name');
  assert.doesNotMatch(text, /\bphoto\b|\bfileName\b|\bimageData\b/i, 'no photo field or field name');
  assert.doesNotMatch(text, /photo-sim|eggs|tomato/i, 'no inventory item or its source');
  assert.doesNotMatch(env.measure.summaryText(at), /\bphoto\b|\bimage\b|\bfile\b/i, 'the summary names no photo');
});
