'use strict';

// MEAS-001, acceptance criteria 0-7 of lane-meas-001 (indices as in the
// sequence):
//   0. Opening S3 appends {recipeId, openedAt} to cookLog; the log keeps at
//      most 50 entries and drops entries older than 14 days.
//   1. Pressing `I cooked this` records answer `yes` with a timestamp and
//      shows a visible confirmation within 100 ms.
//   2. On the next app open, an unresolved entry younger than 24 h shows the
//      card `Did you cook <recipe>? Yes / Something else / No`; answering
//      records `yes`, `somethingElse` or `no`.
//   3. An entry unresolved after 24 h becomes `unknown`; `unknown` entries
//      stay in the denominator and are counted separately.
//   4. Pure function `cookedRate(log, now)` returns {opens, yes,
//      somethingElse, no, notYet, unknown, rate} with rate = yes / opens.
//   5. A cookLog entry may carry the optional boolean `timeFilter`; entries
//      without it still load (backward compatible within schemaVersion 1).
//   6. No reward, points, streak, badge, counter or reminder is tied to
//      `I cooked this` or the next-visit card; the confirmation is plain.
//   7. Recognized chips shown, removed and manually added are added to
//      `recognitionStats` as numbers; no photo, file name or image data.
//
// js/measure.js is loaded through the real shell (js/app.js) with the real
// store, catalog and S3 screen into a node:vm context with a minimal DOM,
// exactly like ui-recipe.test.js. "Next app open" is a second boot on the
// same localStorage; Date is frozen where a fixed clock is needed.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const JS = (name) => path.join(ROOT, 'js', name);

const STORAGE_KEY = 'fridgy.v2';
const DAY = 24 * 60 * 60 * 1000;
const COOKED = 'I cooked this';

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
    throw new Error('innerHTML is never used: cook-log text goes in as textContent');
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
    readyState: 'complete',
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
  return { doc, app };
}

class MemoryStorage {
  constructor(seed) {
    this.map = new Map(Object.entries(seed || {}));
  }
  getItem(key) { return this.map.has(key) ? this.map.get(key) : null; }
  setItem(key, value) { this.map.set(key, String(value)); }
  removeItem(key) { this.map.delete(key); }
  record() { return JSON.parse(this.getItem(STORAGE_KEY)); }
}

function seedRecord({ cookLog = [], inventory = ['eggs', 'tomato'] } = {}) {
  return JSON.stringify({
    schemaVersion: 1,
    inventory: inventory.map((name) => ({ name, source: 'manual' })),
    prefs: { diet: '', avoid: [], onboardingDone: true },
    cookLog,
  });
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

// Boots the app on the given storage; `screen` defaults to S2, the screen the
// rest of the app opens S3 from.
function boot(storage, now, screen = 's2') {
  const { doc, app } = documentWith();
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
    Date: now ? frozenDate(now) : Date,
    setTimeout,
    clearTimeout,
    console,
  };
  sandbox.window = { location: { search: '?screen=' + screen } };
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
  run(JS('measure.js'));
  return { ctx: sandbox.FridgyApp, app, sandbox, storage };
}

function byClass(root, name) {
  return root.all().filter((el) => new RegExp(`\\b${name}\\b`).test(el.className));
}

function button(root, label) {
  return root.all().find((el) => el.tagName === 'BUTTON' && el.textContent.trim() === label);
}

// The S2 -> S3 hop the user makes: tap the first result row.
function openS3(env) {
  const row = byClass(env.app, 'results-row')[0];
  assert.ok(row, 'S2 shows at least one result to open');
  const id = row.getAttribute('data-recipe-id');
  const started = Date.now();
  row.click();
  return { id, ms: Date.now() - started };
}

function catalogName(env, id) {
  return env.sandbox.FridgyCatalog.recipes.find((r) => r.id === id).name;
}

// --- criterion 0: append on open, 50 cap, 14-day drop --------------------

test('criterion 0: opening S3 appends exactly one {recipeId, openedAt} entry', () => {
  const storage = new MemoryStorage({ [STORAGE_KEY]: seedRecord() });
  const env = boot(storage);
  const { id } = openS3(env);
  assert.equal(env.app.dataset.screen, 's3', 'the row opens S3');

  const log = env.ctx.state.cookLog;
  assert.equal(log.length, 1, 'one entry for one open');
  assert.equal(log[0].recipeId, id, 'the entry names the opened recipe');
  assert.equal(typeof log[0].openedAt, 'number', 'openedAt is a timestamp');
  assert.ok(Math.abs(Date.now() - log[0].openedAt) < 5000);

  const stored = storage.record().cookLog;
  assert.equal(stored.length, 1, 'the entry is saved through the store');
  assert.equal(stored[0].recipeId, id);
});

test('criterion 0: the log never holds more than 50 entries', () => {
  const at = Date.now();
  const old = [];
  for (let i = 0; i < 60; i += 1) old.push({ recipeId: 'r' + i, openedAt: at - (60 - i) * 1000 });
  const storage = new MemoryStorage({ [STORAGE_KEY]: seedRecord({ cookLog: old }) });
  const env = boot(storage);
  const { id } = openS3(env);

  const log = env.ctx.state.cookLog;
  assert.equal(log.length, 50, 'exactly 50 entries are kept');
  assert.equal(log[0].recipeId, id, 'the newest entry is the one just opened');
  assert.ok(log.every((e) => e.recipeId !== 'r0' && e.recipeId !== 'r10'), 'the oldest entries were cut');
  assert.equal(storage.record().cookLog.length, 50, 'the cap also holds in storage');
});

test('criterion 0: entries older than 14 days are dropped', () => {
  const at = Date.now();
  const log = [
    { recipeId: 'stale', openedAt: at - 15 * DAY, answer: 'yes', answeredAt: at - 15 * DAY },
    { recipeId: 'edge', openedAt: at - 14 * DAY - 1000, answer: 'no', answeredAt: at - 14 * DAY },
    { recipeId: 'fresh', openedAt: at - 13 * DAY, answer: 'yes', answeredAt: at - 13 * DAY },
  ];
  const storage = new MemoryStorage({ [STORAGE_KEY]: seedRecord({ cookLog: log }) });
  const env = boot(storage);
  const { id } = openS3(env);

  const ids = env.ctx.state.cookLog.map((e) => e.recipeId);
  assert.ok(!ids.includes('stale'), 'a 15-day-old entry is gone');
  assert.ok(!ids.includes('edge'), 'an entry just past 14 days is gone');
  assert.ok(ids.includes('fresh'), 'a 13-day-old entry is kept');
  assert.ok(ids.includes(id), 'the new entry is kept');
  assert.deepEqual(storage.record().cookLog.map((e) => e.recipeId).sort(),
    env.ctx.state.cookLog.map((e) => e.recipeId).sort(), 'storage matches the pruned log');
});

// --- criterion 1: `I cooked this` -> yes + timestamp + confirmation ------

test('criterion 1: `I cooked this` answers the open entry `yes` with a timestamp', () => {
  const storage = new MemoryStorage({ [STORAGE_KEY]: seedRecord() });
  const env = boot(storage);
  const { id } = openS3(env);

  const cooked = button(env.app, COOKED);
  assert.ok(cooked, 'S3 has the `I cooked this` button');
  const before = Date.now();
  cooked.click();

  const entry = env.ctx.state.cookLog.find((e) => e.recipeId === id);
  assert.equal(entry.answer, 'yes', 'the answer is yes');
  assert.equal(typeof entry.answeredAt, 'number', 'the answer carries a timestamp');
  assert.ok(entry.answeredAt >= before, 'the timestamp is the moment of the tap');
  assert.equal(env.ctx.state.cookLog.length, 1, 'the open entry was answered, not doubled');
  assert.equal(storage.record().cookLog.find((e) => e.recipeId === id).answer, 'yes', 'saved through the store');
});

test('criterion 1: a visible confirmation appears within 100 ms of the tap', () => {
  const storage = new MemoryStorage({ [STORAGE_KEY]: seedRecord() });
  const env = boot(storage);
  openS3(env);
  const started = Date.now();
  button(env.app, COOKED).click();
  const elapsed = Date.now() - started;

  const note = byClass(env.app, 'recipe-confirmation')[0];
  assert.ok(note, 'a confirmation element is on S3');
  assert.ok(note.textContent.trim().length > 0, 'the confirmation is visible text');
  assert.equal(note.getAttribute('role'), 'status', 'it is announced as a status');
  assert.ok(elapsed < 100, `the confirmation is painted within 100 ms (took ${elapsed} ms)`);
  assert.equal(env.app.dataset.screen, 's3', 'S3 stays open');

  // The confirmation is plain: no points, streak, badge or counter.
  const text = env.app.textContent;
  assert.ok(!/\bpoints?\b|\bstreak\b|\bbadge\b/i.test(text), 'no reward text');
});

test('a second tap after the answer does not add a duplicate entry', () => {
  const storage = new MemoryStorage({ [STORAGE_KEY]: seedRecord() });
  const env = boot(storage);
  const { id } = openS3(env);
  button(env.app, COOKED).click();
  button(env.app, COOKED).click();
  assert.equal(env.ctx.state.cookLog.filter((e) => e.recipeId === id).length, 1);
});

// --- criterion 2: the next-visit card ------------------------------------

function card(root) {
  return byClass(root, 'cook-prompt')[0] || null;
}

function answers(crd) {
  return crd ? crd.all().filter((el) => el.tagName === 'BUTTON') : [];
}

// Boots on S1, replies to the card on a given answer and returns the log.
function replyTo(answerLabel, { ageMs = 2 * 60 * 60 * 1000, storage } = {}) {
  const at = Date.now();
  const recipeId = 'eggplant-tomato-bake';
  const seed = storage || new MemoryStorage({
    [STORAGE_KEY]: seedRecord({ cookLog: [{ recipeId, openedAt: at - ageMs }] }),
  });
  const env = boot(seed, at, 's1');
  assert.equal(env.app.dataset.screen, 's1', 'a plain app open lands on S1');
  const crd = card(env.app);
  assert.ok(crd, 'the card is at the top of S1');
  assert.equal(env.app.children[0], crd, 'the card is the first thing on S1');
  const target = answers(crd).find((b) => b.textContent.trim() === answerLabel);
  assert.ok(target, 'the card offers ' + answerLabel);
  target.click();
  const entry = env.ctx.state.cookLog.find((e) => e.recipeId === recipeId);
  return { env, entry, storage: seed };
}

test('criterion 2: an unresolved entry younger than 24 h shows `Did you cook <recipe>?` with three answers', () => {
  const at = Date.now();
  const recipeId = 'eggplant-tomato-bake';
  const env = boot(new MemoryStorage({
    [STORAGE_KEY]: seedRecord({ cookLog: [{ recipeId, openedAt: at - 2 * 60 * 60 * 1000 }] }),
  }), at, 's1');

  const crd = card(env.app);
  assert.ok(crd, 'the card is shown on S1');
  const name = catalogName(env, recipeId);
  const question = byClass(crd, 'cook-prompt-title')[0];
  assert.ok(question, 'the card asks its question');
  assert.equal(question.textContent.replace(/\s+/g, ' ').trim(), `Did you cook ${name}?`,
    'the question names the recipe');
  assert.deepEqual(answers(crd).map((b) => b.textContent.trim()),
    ['Yes', 'Something else', 'No'], 'the three answers, in order');
});

test('criterion 2: answering Yes records `yes` with a timestamp', () => {
  const { entry, storage } = replyTo('Yes');
  assert.equal(entry.answer, 'yes');
  assert.equal(typeof entry.answeredAt, 'number');
  const stored = storage.record().cookLog[0];
  assert.equal(stored.answer, 'yes', 'the answer is saved');
});

test('criterion 2: answering Something else records `somethingElse`', () => {
  const { entry } = replyTo('Something else');
  assert.equal(entry.answer, 'somethingElse');
});

test('criterion 2: answering No records `no`', () => {
  const { entry } = replyTo('No');
  assert.equal(entry.answer, 'no');
});

test('criterion 2: answering disappears the card and the open entry only counts once', () => {
  const { env } = replyTo('Yes');
  // S1 is redrawn after the answer: the card is gone and the log untouched.
  env.ctx.navigate('s1');
  assert.equal(card(env.app), null, 'no card once the entry is answered');
  assert.equal(env.ctx.state.cookLog.length, 1, 'no extra entry was appended');
});

test('criterion 2: an entry past 24 h is not shown for an answer', () => {
  const at = Date.now();
  const env = boot(new MemoryStorage({
    [STORAGE_KEY]: seedRecord({ cookLog: [{ recipeId: 'eggplant-tomato-bake', openedAt: at - 25 * 60 * 60 * 1000 }] }),
  }), at, 's1');
  assert.equal(card(env.app), null, 'an older-than-24h entry is not asked about');
});

// --- the cookLog stays schemaVersion 1 ----------------------------------

test('the saved record keeps schemaVersion 1 and plain entry fields', () => {
  const storage = new MemoryStorage({ [STORAGE_KEY]: seedRecord() });
  const env = boot(storage);
  const { id } = openS3(env);
  button(env.app, COOKED).click();
  env.ctx.save();

  const record = storage.record();
  assert.equal(record.schemaVersion, 1);
  const entry = record.cookLog.find((e) => e.recipeId === id);
  for (const key of Object.keys(entry)) {
    assert.ok(['recipeId', 'openedAt', 'answer', 'answeredAt', 'timeFilter'].includes(key),
      `unexpected cookLog field ${key}`);
  }
});

// --- criterion 3: unresolved after 24 h -> `unknown`, kept, separate ------

test('criterion 3: an entry unresolved after 24 h becomes `unknown` and stays in the log', () => {
  const at = Date.now();
  const recipeId = 'eggplant-tomato-bake';
  // The app is opened a day and a bit after the cooking, on S1.
  const env = boot(new MemoryStorage({
    [STORAGE_KEY]: seedRecord({ cookLog: [{ recipeId, openedAt: at - 25 * 60 * 60 * 1000 }] }),
  }), at, 's1');
  const stored = env.storage.record().cookLog;

  assert.equal(stored.length, 1, 'the entry is not dropped from the log');
  assert.equal(stored[0].recipeId, recipeId, 'it still names the recipe');
  assert.equal(stored[0].answer, 'unknown', 'it is answered `unknown`');
  assert.equal(typeof stored[0].answeredAt, 'number', 'the resolution carries a timestamp');
  assert.equal(card(env.app), null, 'it is never shown for an answer');
});

test('criterion 3: `unknown` stays in the denominator and is counted separately', () => {
  const at = Date.now();
  const HOUR = 60 * 60 * 1000;
  const env = boot(new MemoryStorage({
    [STORAGE_KEY]: seedRecord({
      cookLog: [
        { recipeId: 'a', openedAt: at - 30 * HOUR },
        { recipeId: 'b', openedAt: at - 2 * HOUR },
        { recipeId: 'c', openedAt: at - 3 * HOUR, answer: 'yes', answeredAt: at - 2 * HOUR },
        { recipeId: 'd', openedAt: at - 4 * HOUR, answer: 'no', answeredAt: at - 3 * HOUR },
      ],
    }),
  }), at, 's1');

  const stats = env.sandbox.FridgyMeasure.cookedRate(env.ctx.state.cookLog, at);
  assert.equal(stats.opens, 4, 'the unknown entry counts as an open');
  assert.equal(stats.unknown, 1, 'and is reported in its own bucket');
  assert.equal(stats.notYet, 1, 'the young open entry is `notYet`, not `unknown`');
  assert.equal(stats.yes, 1);
  assert.equal(stats.no, 1);
  assert.equal(stats.rate, 0.25, 'rate = yes / opens, unknown in the denominator');
});

// --- criterion 4: cookedRate(log, now) -----------------------------------

function rate(log, at) {
  const env = boot(new MemoryStorage({ [STORAGE_KEY]: seedRecord() }), at);
  return JSON.parse(JSON.stringify(env.sandbox.FridgyMeasure.cookedRate(log, at)));
}

const N = 10 * 60 * 60 * 1000; // ten hours

function mixedLog(at) {
  return [
    // every answer once
    { recipeId: 'yes1', openedAt: at - N, answer: 'yes', answeredAt: at - N + 1000 },
    { recipeId: 'yes2', openedAt: at - 2 * N, answer: 'yes', answeredAt: at - 2 * N + 1000 },
    { recipeId: 'else', openedAt: at - 3 * N, answer: 'somethingElse', answeredAt: at - 3 * N + 1000 },
    { recipeId: 'no', openedAt: at - 4 * N, answer: 'no', answeredAt: at - 4 * N + 1000 },
    { recipeId: 'gone', openedAt: at - 5 * N, answer: 'unknown', answeredAt: at - 4 * N },
    // unresolved: one inside the 24 h window, one outside
    { recipeId: 'fresh', openedAt: at - 1 * N },
    { recipeId: 'stale', openedAt: at - 23 * N },
  ];
}

test('criterion 4: cookedRate returns every bucket of the fixture and rate = yes / opens', () => {
  const at = Date.now();
  const stats = rate(mixedLog(at), at);
  assert.deepEqual(Object.keys(stats).sort(),
    ['no', 'notYet', 'opens', 'rate', 'somethingElse', 'unknown', 'yes'],
    'exactly {opens, yes, somethingElse, no, notYet, unknown, rate}');
  assert.equal(stats.opens, 7);
  assert.equal(stats.yes, 2);
  assert.equal(stats.somethingElse, 1);
  assert.equal(stats.no, 1);
  assert.equal(stats.notYet, 1, 'the fresh unanswered entry is still `notYet`');
  assert.equal(stats.unknown, 2, 'the stored unknown plus the stale open entry');
  assert.equal(stats.rate, 2 / 7, 'rate = yes / opens');
});

test('criterion 4: an empty log reports zeros and a null rate', () => {
  const at = Date.now();
  const stats = rate([], at);
  assert.deepEqual(stats, { opens: 0, yes: 0, somethingElse: 0, no: 0, notYet: 0, unknown: 0, rate: null });
});

test('criterion 4: an entry is `notYet` one millisecond before 24 h and `unknown` at 24 h', () => {
  const at = Date.now();
  const boundary = at - DAY;
  const before = rate([{ recipeId: 'x', openedAt: boundary + 1 }], at);
  assert.equal(before.notYet, 1, 'inside the window');
  assert.equal(before.unknown, 0);

  const on = rate([{ recipeId: 'x', openedAt: boundary }], at);
  assert.equal(on.notYet, 0, 'at exactly 24 h');
  assert.equal(on.unknown, 1, 'the entry is unknown');
  assert.equal(on.opens, 1, 'still in the denominator');
  assert.equal(on.rate, 0, 'yes = 0 over opens = 1');

  const after = rate([{ recipeId: 'x', openedAt: boundary - 1 }], at);
  assert.equal(after.unknown, 1, 'past the boundary');
});

test('criterion 4: a malformed entry is ignored instead of breaking the rate', () => {
  const at = Date.now();
  const stats = rate([
    null,
    { recipeId: 'x' },
    { recipeId: 'y', openedAt: 'yesterday' },
    { recipeId: 'z', openedAt: at - N, answer: 'maybe' },
    { recipeId: 'ok', openedAt: at - N, answer: 'yes', answeredAt: at - N },
  ], at);
  assert.equal(stats.opens, 2, 'only the entry with a numeric openedAt counts');
  assert.equal(stats.yes, 1);
  assert.equal(stats.notYet, 1);
  assert.equal(stats.rate, 0.5);
});

// --- criterion 5: optional boolean `timeFilter`, schemaVersion 1 ---------

test('criterion 5: a cookLog entry may carry `timeFilter` and survives a reload unchanged', () => {
  const at = Date.now();
  const log = [
    { recipeId: 'with', openedAt: at - N, timeFilter: true },
    { recipeId: 'without', openedAt: at - 2 * N },
    { recipeId: 'answered', openedAt: at - 3 * N, answer: 'yes', answeredAt: at - 3 * N, timeFilter: false },
  ];
  const storage = new MemoryStorage({ [STORAGE_KEY]: seedRecord({ cookLog: log }) });
  const env = boot(storage, at, 's1');

  assert.equal(env.ctx.state.schemaVersion, 1, 'no schemaVersion bump');
  assert.equal(env.sandbox.FridgyStore.status, 'ok', 'the record is ours, not foreign');
  const stored = storage.record().cookLog;
  assert.equal(stored.find((e) => e.recipeId === 'with').timeFilter, true, 'true is kept');
  assert.equal(stored.find((e) => e.recipeId === 'answered').timeFilter, false, 'false is kept');
  assert.equal('timeFilter' in stored.find((e) => e.recipeId === 'without'), false,
    'an entry without timeFilter loads as before');

  // cookedRate reads the log with and without the field alike.
  const stats = env.sandbox.FridgyMeasure.cookedRate(stored, at);
  assert.equal(stats.opens, 3);
  assert.equal(stats.yes, 1);
});

test('criterion 5: an entry with `timeFilter` gets the same answer flow as one without', () => {
  const at = Date.now();
  const recipeId = 'eggplant-tomato-bake';
  const storage = new MemoryStorage({
    [STORAGE_KEY]: seedRecord({ cookLog: [{ recipeId, openedAt: at - N, timeFilter: true }] }),
  });
  const env = boot(storage, at, 's1');
  const crd = card(env.app);
  assert.ok(crd, 'a time-filtered open entry still shows the card');
  answers(crd).find((b) => b.textContent === 'No').click();

  const entry = storage.record().cookLog.find((e) => e.recipeId === recipeId);
  assert.equal(entry.answer, 'no', 'the answer is recorded as usual');
  assert.equal(entry.timeFilter, true, 'the filter that was chosen is kept as it was');
});

test('criterion 5: the record without any timeFilter still loads and saves as schemaVersion 1', () => {
  const storage = new MemoryStorage({ [STORAGE_KEY]: seedRecord() });
  const env = boot(storage);
  const { id } = openS3(env);
  button(env.app, COOKED).click();
  const record = storage.record();
  assert.equal(record.schemaVersion, 1);
  const entry = record.cookLog.find((e) => e.recipeId === id);
  assert.equal('timeFilter' in entry, false, 'MEAS-001 never writes timeFilter itself (UI-006 does)');
});

// --- criterion 6: no reward, points, streak, badge, counter, reminder ----

function scripts(dir, out) {
  out = out || [];
  fs.readdirSync(dir, { withFileTypes: true }).forEach((dirent) => {
    const file = path.join(dir, dirent.name);
    if (dirent.isDirectory()) scripts(file, out);
    else if (/\.(js|html|css)$/.test(dirent.name)) out.push(file);
  });
  return out;
}

// Comments explain the rule ("no points, streak..."); only the code a user
// can reach is scanned. Exported source maps a bad string in a comment too,
// so the exception is limited to comments, not to whole files.
function stripComments(text) {
  return text
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1');
}

test('criterion 6: the static scan finds no reward construct in any shipped script', () => {
  const REWARD = /\bpoints?\b|\bstreak\b|\bbadge\b|\bcounter\b|\breminder\b|\bshare\b/i;
  const shipped = scripts(ROOT).filter((file) => !/\.test\.js$/.test(file));
  const offenders = shipped.filter((file) => REWARD.test(stripComments(fs.readFileSync(file, 'utf8'))));
  assert.deepEqual(offenders.map((f) => path.relative(ROOT, f)), [],
    'no points, streak, badge, counter, reminder or share in the shipped js/, css/ or index.html');
});

test('criterion 6: the confirmation is plain and the surfaced text carries no reward', () => {
  const storage = new MemoryStorage({ [STORAGE_KEY]: seedRecord() });
  const env = boot(storage);
  openS3(env);
  button(env.app, COOKED).click();
  const note = byClass(env.app, 'recipe-confirmation')[0];
  assert.ok(note, 'a confirmation is shown');
  assert.ok(!/\bpoints?\b|\bstreak\b|\bbadge\b|\bcounter\b|\breminder\b/i.test(note.textContent),
    'the confirmation text is plain');
  // And nothing in the module itself builds a reward surface.
  const source = stripComments(fs.readFileSync(JS('measure.js'), 'utf8'));
  assert.ok(!/\bpoints?\b|\bstreak\b|\bbadge\b|\breminder\b/i.test(source), 'measure.js has no reward construct');
});

test('criterion 6: the next-visit card carries the question and answers only', () => {
  const at = Date.now();
  const env = boot(new MemoryStorage({
    [STORAGE_KEY]: seedRecord({ cookLog: [{ recipeId: 'eggplant-tomato-bake', openedAt: at - N }] }),
  }), at, 's1');
  const crd = card(env.app);
  assert.ok(crd);
  const text = crd.textContent;
  assert.ok(!/\bpoints?\b|\bstreak\b|\bbadge\b|\bcounter\b|\breminder\b/i.test(text), 'no reward on the card');
  assert.equal(answers(crd).length, 3, 'only the three answers are actionable');
});

// --- criterion 7: recognition counts, numbers only -----------------------

function preseedInventory(state) {
  if (!Array.isArray(state.inventory)) state.inventory = [];
  state.inventory.push({ name: 'eggs', source: 'photo-sim' }, { name: 'spinach', source: 'photo-sim' });
}

function fridgePhoto(app) {
  return app.all().find((el) => /\bfridge-photo\b/.test(el.className));
}

// The kept/removed toggle of every recognized chip, in list order.
function photoToggles(app) {
  return app.all().filter((el) =>
    el.tagName === 'BUTTON' && /\bphoto-chip-toggle\b/.test(el.className));
}

// A recognized chip shown by a chosen photo; clicking it removes the item.
// The toggle's class changes to `photo-chip-toggle-removed` (UI-007), so the
// chip is matched by its name and a toggle is found inside it.
function removeRecognized(app, name) {
  const chip = app.all().find((el) =>
    /\bphoto-chip\b/.test(el.className) && !/\bphoto-chip-list\b/.test(el.className) &&
    el.children.length && el.children[0].textContent === name);
  assert.ok(chip, `the photo lists ${name}`);
  const toggle = chip.children.find((el) => /\bphoto-chip-toggle\b/.test(el.className));
  assert.ok(toggle, `${name} has a kept/removed toggle`);
  assert.match(toggle.textContent, /kept/, `${name} starts kept`);
  toggle.click();
}

function addIngredient(app, name) {
  const field = app.all().find((el) => el.id === 'ingredient');
  field.value = name;
  field.dispatch('input', {});
  app.all().find((el) => /\bfridge-add\b/.test(el.className)).click();
}

function choosePhotoOn(app) {
  // The input only fires `change`; its value (a fake file path) must never
  // reach the record.
  const input = app.all().find((el) => /\bfridge-photo-input\b/.test(el.className));
  input.value = 'C:\\Users\\Jane\\Pictures\\fridge-2026.jpg';
  input.dispatch('change', {});
}

test('criterion 7: a photo adds shown/removed/manualAdded counts to recognitionStats as numbers', () => {
  const storage = new MemoryStorage({ [STORAGE_KEY]: seedRecord({ inventory: [] }) });
  const env = boot(storage, undefined, 's1');
  // A photo's chips are on screen; one is removed, and one item is added by
  // hand before the next photo.
  choosePhotoOn(env.app);
  assert.ok(photoToggles(env.app).length > 0, 'the photo listed chips to keep or remove');
  removeRecognized(env.app, 'eggs');
  addIngredient(env.app, 'basil');
  choosePhotoOn(env.app);

  const shown = env.sandbox.FridgyRecognize.fixtures['salad-drawer'].length;
  const stats = storage.record().recognitionStats;
  assert.ok(stats, 'recognitionStats are saved');
  assert.deepEqual(Object.keys(stats), ['shown', 'removed', 'manualAdded'], 'three numeric counts');
  for (const field of Object.keys(stats)) {
    assert.equal(typeof stats[field], 'number', `${field} is a number`);
    assert.ok(isFinite(stats[field]) && stats[field] >= 0, `${field} is a sane number`);
  }
  // Two photos were taken; recognitionStats is the running total for both.
  assert.equal(stats.shown, 2 * shown, 'every recognized chip of every photo is counted');
  assert.equal(stats.removed, 1, 'the chip toggled to removed is counted');
  assert.equal(stats.manualAdded, 1, 'the manual add since the first photo is counted once');
});

test('criterion 7: counts accumulate across photos', () => {
  const storage = new MemoryStorage({ [STORAGE_KEY]: seedRecord({ inventory: [] }) });
  const env = boot(storage, undefined, 's1');
  const shown = env.sandbox.FridgyRecognize.fixtures['salad-drawer'].length;

  choosePhotoOn(env.app);
  const first = storage.record().recognitionStats;
  assert.equal(first.shown, shown);
  assert.equal(first.removed, 0, 'a fresh photo has nothing removed yet');

  removeRecognized(env.app, 'eggs');
  addIngredient(env.app, 'basil');
  choosePhotoOn(env.app);
  const second = storage.record().recognitionStats;

  assert.equal(second.shown, first.shown + shown, 'later photos keep counting');
  assert.equal(second.removed, first.removed + 1, 'removed keeps its own count');
  assert.equal(second.manualAdded, first.manualAdded + 1,
    'an add that was already sent is not counted twice');
});

test('criterion 7: nothing but numbers is stored, even with a file name on the input', () => {
  const storage = new MemoryStorage({ [STORAGE_KEY]: seedRecord({ inventory: [] }) });
  const env = boot(storage, undefined, 's1');
  choosePhotoOn(env.app);
  const raw = JSON.stringify(storage.record());
  assert.ok(!/\.jpg|Pictures|Jane|fridge-2026/i.test(raw), 'no file name or path reaches the record');
  assert.ok(!/data:|\bbase64\b|\bimage\b/i.test(raw), 'no image data reaches the record');
  const stats = storage.record().recognitionStats;
  for (const value of Object.values(stats)) assert.equal(typeof value, 'number');
});
