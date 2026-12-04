'use strict';

// MEAS-001, acceptance criteria 0-2 of lane-meas-001 (indices as in the
// sequence):
//   0. Opening S3 appends {recipeId, openedAt} to cookLog; the log keeps at
//      most 50 entries and drops entries older than 14 days.
//   1. Pressing `I cooked this` records answer `yes` with a timestamp and
//      shows a visible confirmation within 100 ms.
//   2. On the next app open, an unresolved entry younger than 24 h shows the
//      card `Did you cook <recipe>? Yes / Something else / No`; answering
//      records `yes`, `somethingElse` or `no`.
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
  run(JS('app.js'));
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
