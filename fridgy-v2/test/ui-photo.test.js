'use strict';

// UI-007, acceptance criteria 0-2 of lane-ui-007.
// The module under test is js/ui-fridge.js loaded through the real shell
// (js/app.js) together with js/store.js and js/recognize.js into a node:vm
// context with a minimal DOM and a test-double localStorage. Criterion 3-6
// (photo bytes stay on device, network silence, measure.js hand-off, etc.)
// belong to later criterion units and are not asserted here.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const APP = path.join(ROOT, 'js', 'app.js');
const FRIDGE = path.join(ROOT, 'js', 'ui-fridge.js');
const FRIDGE_CSS = path.join(ROOT, 'css', 'ui-fridge.css');
const STORE = path.join(ROOT, 'js', 'store.js');
const RECOGNIZE = path.join(ROOT, 'js', 'recognize.js');

// --- minimal DOM (subset sufficient for ui-fridge.js / app.js / store.js) --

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
  detachChildren() {
    this.children.forEach((c) => { c.parentNode = null; });
    this.children = [];
  }
  setAttribute(name, value) {
    this.attributes[name] = String(value);
    if (name === 'class') this.className = String(value);
  }
  getAttribute(name) {
    return name in this.attributes ? this.attributes[name] : null;
  }
  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  addEventListener(type, fn) {
    (this.listeners[type] = this.listeners[type] || []).push(fn);
  }
  dispatch(type, event) {
    (this.listeners[type] || []).forEach((fn) => fn(event));
  }
  click() { this.dispatch('click', { type: 'click' }); }
  focus() {
    if (arguments.length !== 0) throw new TypeError('focus() takes no arguments');
    this.ownerDocument.activeElement = this;
  }
  all() {
    const out = [];
    for (const c of this.children) out.push(c, ...c.all());
    return out;
  }
  descendants(predicate) { return this.all().filter(predicate); }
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

function boot() {
  const { doc, app } = documentWith();
  const storage = new MemoryStorage();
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
    Date,
    setTimeout,
    clearTimeout,
    console,
  };
  sandbox.window = { location: { search: '?screen=s1' } };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  const run = (file, label) => vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: label });
  // index.html load order (data block is inlined in the real file and not
  // needed here; store/recognize precede app/ui-fridge).
  run(STORE, 'js/store.js');
  run(RECOGNIZE, 'js/recognize.js');
  run(APP, 'js/app.js');
  run(FRIDGE, 'js/ui-fridge.js');
  return { ctx: sandbox.FridgyApp, app, doc, sandbox, storage };
}

function q(app, predicate) { return app.all().filter(predicate); }
function primaryOf(app) { return app.all().filter((el) => /\bbtn-primary\b/.test(el.className)); }
function photoButton(app) { return app.all().find((el) => /\bfridge-photo\b/.test(el.className)); }
function photoInput(app) { return app.all().find((el) => /\bfridge-photo-input\b/.test(el.className)); }
function simNotice(app) { return app.all().find((el) => /\bfridge-sim\b/.test(el.className)); }
function photoChips(app) { return app.all().filter((el) => /\bphoto-chip\b/.test(el.className) && !/\bphoto-chip-(name|toggle)\b/.test(el.className)); }

// --- criterion 0: secondary photo button, still one primary ----------------

test('criterion 0: S1 shows a secondary "Add a photo of your fridge" button', () => {
  const env = boot();
  const btn = photoButton(env.app);
  assert.ok(btn, 'the photo button exists');
  assert.equal(btn.tagName, 'BUTTON');
  assert.match(btn.textContent, /Add a photo of your fridge/);
  assert.ok(btn.classList.contains('btn-secondary'), 'the photo control is secondary, not primary');
  assert.ok(!/\bbtn-primary\b/.test(btn.className), 'the photo control is not styled primary');
});

test('criterion 0: the photo input accepts images and allows camera capture', () => {
  const env = boot();
  const input = photoInput(env.app);
  assert.ok(input, 'a file input exists');
  assert.equal(input.type, 'file');
  assert.equal(input.getAttribute('accept'), 'image/*');
  assert.equal(input.getAttribute('capture'), 'environment');
});

test('criterion 0: the primary button stays "What can I cook?" and is still the only primary', () => {
  const env = boot();
  const primary = primaryOf(env.app);
  assert.equal(primary.length, 1, 'exactly one primary button');
  assert.equal(primary[0].textContent, 'What can I cook?');
});

// --- criterion 1: recognized chips with kept/removed toggle ----------------

test('criterion 1: choosing a photo shows a list of recognized chips, all kept by default', () => {
  const env = boot();
  const input = photoInput(env.app);
  input.dispatch('change', {});
  const chips = photoChips(env.app);
  assert.ok(chips.length >= 1, 'recognized chips are listed');
  chips.forEach((chip) => {
    const toggle = chip.descendants((el) => /\bphoto-chip-toggle\b/.test(el.className))[0];
    assert.ok(toggle, 'each recognized item has a state toggle');
    assert.equal(toggle.textContent, 'kept', 'default state is kept');
    assert.equal(toggle.getAttribute('aria-pressed'), 'true');
  });
});

test('criterion 1: one click toggles kept -> removed and back', () => {
  const env = boot();
  const input = photoInput(env.app);
  input.dispatch('change', {});

  const firstChip = photoChips(env.app)[0];
  const nameEl = firstChip.descendants((el) => /\bphoto-chip-name\b/.test(el.className))[0];
  const name = nameEl.textContent;

  const toggleFor = () => photoChips(env.app)
    .find((c) => c.descendants((el) => /\bphoto-chip-name\b/.test(el.className))[0].textContent === name)
    .descendants((el) => /\bphoto-chip-toggle\b/.test(el.className))[0];

  // After each toggle the list is re-rendered, so re-query the toggle node.
  toggleFor().click();
  assert.equal(toggleFor().textContent, 'removed');
  assert.equal(toggleFor().getAttribute('aria-pressed'), 'false');

  toggleFor().click();
  assert.equal(toggleFor().textContent, 'kept');
  assert.equal(toggleFor().getAttribute('aria-pressed'), 'true');
});

test('criterion 1: a recognized toggle is a real button keyboard-reachable', () => {
  const env = boot();
  const input = photoInput(env.app);
  input.dispatch('change', {});
  const toggle = photoChips(env.app)[0]
    .descendants((el) => /\bphoto-chip-toggle\b/.test(el.className))[0];
  assert.equal(toggle.tagName, 'BUTTON');
  assert.equal(toggle.type, 'button');
});

test('criterion 1: toggling a recognized item updates the inventory (kept enters, removed leaves)', () => {
  const env = boot();
  const input = photoInput(env.app);
  input.dispatch('change', {});

  const firstName = env.ctx.state.inventory.map((i) => i.name);
  assert.ok(firstName.length >= 1, 'starts in inventory (all kept)');

  const chip = photoChips(env.app)[0];
  const name = chip.descendants((el) => /\bphoto-chip-name\b/.test(el.className))[0].textContent;
  const toggle = chip.descendants((el) => /\bphoto-chip-toggle\b/.test(el.className))[0];

  toggle.click();
  assert.ok(!env.ctx.state.inventory.some((i) => i.name.toLowerCase() === name.toLowerCase()),
    'removed item is not in the inventory');
});

// --- criterion 2: simulated notice, no AI/detection claim -----------------

test('criterion 2: "Simulated recognition for the demo" sits next to the list', () => {
  const env = boot();
  const notice = simNotice(env.app);
  assert.ok(notice, 'the simulated-recognition notice is present');
  assert.equal(notice.textContent, 'Simulated recognition for the demo');
});

test('criterion 2: no UI string claims AI or automatic detection by a model', () => {
  const env = boot();
  const text = env.app.textContent.toLowerCase();
  const banned = ['artificial intelligence', ' ai ', 'automatic detection', 'auto-detected', 'model detects', 'recognized by ai'];
  for (const phrase of banned) {
    assert.ok(!text.includes(phrase), `no "${phrase}" claim`);
  }
});

// --- stylesheet: photo toggle is at least 44x44 ---------------------------

test('criterion 1: ui-fridge.css sizes photo toggles at 44px from the token', () => {
  const css = fs.readFileSync(FRIDGE_CSS, 'utf8');
  const rule = css.match(/\.photo-chip-toggle\s*\{([^}]*)\}/);
  assert.ok(rule, '.photo-chip-toggle rule exists');
  assert.match(rule[1], /min-width:\s*var\(--size-touch-min\)/);
  assert.match(rule[1], /min-height:\s*var\(--size-touch-min\)/);
});
