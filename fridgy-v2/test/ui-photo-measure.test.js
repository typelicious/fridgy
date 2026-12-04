'use strict';

// UI-007, acceptance criterion 6 of lane-ui-007:
//   Counts only (shown, removed, manually added) are handed to `js/measure.js`
//   per photo; no photo, file name or image data.
//
// js/ui-fridge.js is loaded through the real shell (js/app.js) together with
// js/store.js and js/recognize.js into a node:vm context with a minimal DOM
// and a test-double localStorage. js/measure.js is replaced by a spy so the
// hand-off contract is asserted exactly, independent of the MEAS-001/MEAS-002
// implementation that will ship later.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const JS = (name) => path.join(ROOT, 'js', name);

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
  removeAttribute(name) {
    delete this.attributes[name];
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
  focus() { this.ownerDocument.activeElement = this; }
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
  }
  getItem(key) { return this.map.has(key) ? this.map.get(key) : null; }
  setItem(key, value) { this.map.set(key, String(value)); }
  removeItem(key) { this.map.delete(key); }
  snapshot() { return JSON.stringify([...this.map.entries()]); }
}

// js/measure.js is not implemented yet; it is replaced by this spy whose only
// contract is recordPhoto(counts).
function measureSpy() {
  const calls = [];
  return {
    calls,
    FridgyMeasure: {
      recordPhoto: function (counts) { calls.push(counts); },
    },
  };
}

function boot(options) {
  const seed = (options && options.seed) || undefined;
  const { doc, app } = documentWith();
  const storage = new MemoryStorage(seed);
  const spy = measureSpy();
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
  const run = (file) => vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: path.basename(file) });
  run(JS('catalog.js'));
  run(JS('match.js'));
  run(JS('store.js'));
  run(JS('recognize.js'));
  if (!(options && options.spyMeasure === false)) {
    sandbox.FridgyMeasure = spy.FridgyMeasure;
  }
  run(JS('app.js'));
  run(JS('ui-fridge.js'));
  return { ctx: sandbox.FridgyApp, app, sandbox, storage, calls: spy.calls };
}

function photoInput(app) {
  return app.all().find((el) => /\bfridge-photo-input\b/.test(el.className));
}
// Only the chips inside the recognized list; the list element itself also
// carries the class name.
function photoChips(app) {
  const list = app.all().find((el) => el.className === 'photo-chip-list');
  return list ? list.children : [];
}
function chipNames(app) {
  return photoChips(app).map((c) => c.descendants((el) => /\bphoto-chip-name\b/.test(el.className))[0].textContent);
}
function toggleByName(app, name) {
  const chip = photoChips(app)
    .find((c) => c.descendants((el) => /\bphoto-chip-name\b/.test(el.className))[0].textContent === name);
  return chip && chip.descendants((el) => /\bphoto-chip-toggle\b/.test(el.className))[0];
}
function choosePhoto(app) {
  app.all().find((el) => /\bfridge-photo\b/.test(el.className)).click();
  photoInput(app).dispatch('change', {});
}
function addManual(env, name) {
  const field = env.app.all().find((el) => el.id === 'ingredient');
  field.value = name;
  env.app.all().find((el) => /\bfridge-add\b/.test(el.className)).click();
}

// --- the hand-off happens per photo, with counts only ---------------------

test('no photo chosen: measure.js is never asked', () => {
  const env = boot();
  assert.deepStrictEqual(env.calls, []);
});

test('choosing a photo hands exactly one {shown, removed, manualAdded} record to measure.js', () => {
  const env = boot();
  choosePhoto(env.app);
  assert.equal(env.calls.length, 1, 'one call per photo');
  // `shown` is every recognized chip the screen renders (criterion 6); it may
  // exceed the deduplicated inventory the store persists.
  const shown = photoChips(env.app).length;
  assert.deepStrictEqual({ ...env.calls[0] }, { shown, removed: 0, manualAdded: 0 });
});

test('manual adds are counted per photo, regardless of order', () => {
  const env = boot();
  addManual(env, 'tofu');
  addManual(env, 'onion');
  choosePhoto(env.app);
  assert.equal(env.calls.length, 1);
  assert.equal(env.calls[0].manualAdded, 2);
  assert.equal(env.calls[0].removed, 0);
});

test('a second photo reports its own counts (shown resets, manual adds accumulate)', () => {
  const env = boot();
  choosePhoto(env.app);
  const first = photoChips(env.app).length;
  assert.equal(env.calls[0].shown, first);

  // A name outside the recognized fixture so the add is not a duplicate.
  addManual(env, 'tofu');
  choosePhoto(env.app);
  assert.equal(env.calls.length, 2, 'one call per photo');
  assert.equal(env.calls[1].shown, photoChips(env.app).length);
  assert.equal(env.calls[1].removed, 0);
  assert.equal(env.calls[1].manualAdded, 1, 'only the add since the first photo');
});

test('the removed count follows the kept/removed toggles made for the photo', () => {
  const env = boot();
  choosePhoto(env.app);
  const total = photoChips(env.app).length;
  toggleByName(env.app, chipNames(env.app)[0]).click();
  toggleByName(env.app, chipNames(env.app)[1]).click();
  choosePhoto(env.app);
  assert.equal(env.calls.length, 2);
  assert.equal(env.calls[1].shown, total);
  assert.equal(env.calls[1].removed, 2);
});

test('a duplicate manual add (already recognized) is not counted', () => {
  const env = boot();
  choosePhoto(env.app);
  addManual(env, chipNames(env.app)[0].toUpperCase());
  choosePhoto(env.app);
  assert.equal(env.calls[1].manualAdded, 0);
});

test('the hand-off carries counts only: three integer keys and nothing else', () => {
  const env = boot();
  addManual(env, 'tofu');
  choosePhoto(env.app);
  const counts = env.calls[0];
  assert.deepStrictEqual(Object.keys(counts).sort(), ['manualAdded', 'removed', 'shown']);
  for (const value of Object.values(counts)) {
    assert.equal(typeof value, 'number');
    assert.ok(Number.isInteger(value) && value >= 0);
  }
});

test('no photo, file name or image data is handed over or stored', () => {
  const env = boot();
  // A browser file input carries `files`; the screen must ignore it entirely.
  const input = photoInput(env.app);
  input.files = [{
    name: 'my-kitchen-photo.jpg',
    type: 'image/jpeg',
    size: 123456,
    lastModified: Date.now(),
  }];
  choosePhoto(env.app);

  const blob = JSON.stringify(env.calls);
  assert.ok(!/\.(jpe?g|png|heic|gif|webp)/i.test(blob), 'no file name reaches measure.js');
  assert.ok(!/my-kitchen-photo/.test(blob), 'the file name is never read');
  assert.ok(!/data:image|base64|iVBORw0KGgo|\/9j\//i.test(blob), 'no image bytes reach measure.js');
  assert.ok(!/\bBlob\b|\bFile\b|123456/.test(blob), 'no file object or size reaches measure.js');

  const stored = env.storage.snapshot();
  assert.ok(!/my-kitchen-photo|data:image|iVBORw0KGgo|\/9j\/|123456/.test(stored),
    'no photo, file name or image data in storage');
});

test('a missing measure.js never breaks the photo flow', () => {
  const env = boot({ spyMeasure: false });
  choosePhoto(env.app);
  assert.ok(photoChips(env.app).length >= 1, 'the recognized list still appears');
  assert.ok(env.ctx.state.inventory.length >= 1, 'kept items still enter the inventory');
});
