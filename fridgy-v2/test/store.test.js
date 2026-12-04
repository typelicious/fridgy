'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const KEY = 'fridgy.v2';

// Minimal localStorage double backed by a plain map.
function memoryStorage(initial) {
  const data = new Map(Object.entries(initial || {}));
  return {
    data,
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(key, String(value));
    },
    removeItem(key) {
      data.delete(key);
    },
  };
}

function throwingStorage() {
  const fail = () => {
    throw new Error('storage unavailable');
  };
  return { getItem: fail, setItem: fail, removeItem: fail };
}

// Loads js/store.js fresh into an isolated context, with `localStorage`
// exposed only when a double is passed (a throwing getter otherwise).
function freshStore(storage) {
  const code = fs.readFileSync(path.join(ROOT, 'js', 'store.js'), 'utf8');
  const sandbox = {};
  if (storage) {
    sandbox.localStorage = storage;
  } else {
    Object.defineProperty(sandbox, 'localStorage', {
      get() {
        throw new Error('storage blocked');
      },
      configurable: true,
    });
  }
  vm.runInContext(code, vm.createContext(sandbox), { filename: 'js/store.js' });
  return sandbox.FridgyStore;
}

// Realm-neutral copy for comparisons: vm-created objects have another
// Object prototype, so structural comparison goes through JSON.
function json(value, fallback) {
  return JSON.parse(JSON.stringify(fallback === undefined ? value : fallback));
}

function sampleState() {
  return {
    schemaVersion: 1,
    inventory: [
      { name: 'eggs', source: 'photo-sim' },
      { name: 'rice', source: 'manual' },
    ],
    prefs: { diet: 'vegetarian', avoid: ['nuts'], onboardingDone: true },
    cookLog: [{ recipeId: 'omelette', openedAt: '2026-12-01T18:00:00.000Z', answer: null }],
  };
}

const INDEX = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

// Criterion 0: every access goes through the store module.
test('criterion 0: index.html has no localStorage access outside the store API', () => {
  assert.equal(INDEX.match(/localStorage/g), null);
  const tags = [...INDEX.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  for (const body of tags) {
    assert.doesNotMatch(body, /\blocalStorage\b/);
  }
});

test('criterion 0: store.js reaches storage only inside load/save/reset', () => {
  const source = fs.readFileSync(path.join(ROOT, 'js', 'store.js'), 'utf8');
  for (const line of source.split('\n')) {
    if (!/\blocalStorage\b/.test(line)) continue;
    assert.match(line, /root\.localStorage/, `unexpected direct access: ${line.trim()}`);
  }
  const storage = memoryStorage();
  const store = freshStore(storage);
  store.save(sampleState());
  assert.ok(storage.data.has(KEY));
  store.load();
  store.reset();
  assert.equal(storage.data.has(KEY), false);
  // Without any localStorage at all the module still exposes the same API.
  const blocked = freshStore();
  assert.deepStrictEqual(json(blocked.load().inventory), json([]));
});

// Criterion 1: schemaVersion 1 round trip.
test('criterion 1: saved record carries schemaVersion 1', () => {
  const storage = memoryStorage();
  const store = freshStore(storage);
  const state = sampleState();
  delete state.schemaVersion;
  store.save(state);
  const record = JSON.parse(storage.getItem(KEY));
  assert.equal(record.schemaVersion, 1);
});

test('criterion 1: a schemaVersion 1 fixture loads unchanged', () => {
  const fixture = sampleState();
  fixture.cookLog[0].answer = 'yes';
  const storage = memoryStorage({ [KEY]: JSON.stringify(fixture) });
  const store = freshStore(storage);
  assert.deepStrictEqual(json(store.load()), json(fixture));
  assert.equal(store.status, 'ok');
  assert.equal(storage.getItem(KEY), JSON.stringify(fixture));
});

// Criterion 2: foreign or unparseable records are left alone.
test('criterion 2: schemaVersion 99 is not overwritten or thrown', () => {
  for (const raw of [JSON.stringify({ ...sampleState(), schemaVersion: 99 }), '{not json']) {
    const storage = memoryStorage({ [KEY]: raw });
    const store = freshStore(storage);
    let state;
    assert.doesNotThrow(() => {
      state = store.load();
    });
    assert.deepStrictEqual(json(state.inventory), json([]));
    assert.equal(state.schemaVersion, 1);
    assert.equal(state.prefs.onboardingDone, false);
    assert.equal(state.cookLog.length, 0);
    assert.equal(store.status, 'readonly');
    assert.equal(storage.getItem(KEY), raw);
  }
});

test('criterion 2: loading foreign data does not overwrite it even on later loads', () => {
  const raw = JSON.stringify({ schemaVersion: 2, inventory: [{ name: 'milk' }] });
  const storage = memoryStorage({ [KEY]: raw });
  const store = freshStore(storage);
  store.load();
  store.load();
  assert.equal(store.status, 'readonly');
  assert.equal(storage.getItem(KEY), raw);
});

test('criterion 2: a malformed record of version 1 is also treated as foreign', () => {
  const raw = JSON.stringify({ schemaVersion: 1, inventory: 'eggs' });
  const storage = memoryStorage({ [KEY]: raw });
  const store = freshStore(storage);
  assert.deepStrictEqual(json(store.load().inventory), json([]));
  assert.equal(store.status, 'readonly');
  assert.equal(storage.getItem(KEY), raw);
});

// Criterion 3: storage failures degrade to memory.
test('criterion 3: throwing storage keeps state in memory with status memory', () => {
  const store = freshStore(throwingStorage());
  assert.doesNotThrow(() => store.load());
  assert.equal(store.status, 'memory');
  const saved = json(store.save(sampleState()));
  assert.equal(store.status, 'memory');
  assert.deepStrictEqual(saved.inventory, sampleState().inventory);
  const reloaded = json(store.load());
  assert.deepStrictEqual(reloaded.inventory, sampleState().inventory);
  assert.deepStrictEqual(reloaded.prefs, sampleState().prefs);
  store.reset();
  assert.equal(store.status, 'memory');
  assert.deepStrictEqual(json(store.load().inventory), json([]));
});

test('criterion 3: an absent localStorage object falls back to memory', () => {
  const store = freshStore();
  assert.equal(store.status, 'ok');
  assert.deepStrictEqual(json(store.load().inventory), json([]));
  assert.equal(store.status, 'memory');
  store.save(sampleState());
  assert.equal(store.status, 'memory');
  assert.equal(store.load().inventory.length, 2);
});

test('criterion 3: a quota failure on write leaves memory usable', () => {
  const storage = memoryStorage();
  const store = freshStore(storage);
  store.load();
  storage.setItem = () => {
    throw new Error('quota');
  };
  store.save(sampleState());
  assert.equal(store.status, 'memory');
  assert.equal(store.load().inventory.length, 2);
});

// Criterion 4: reset is surgical.
test('criterion 4: reset removes the fridgy.v2 key and nothing else', () => {
  const storage = memoryStorage({ [KEY]: JSON.stringify(sampleState()), other: 'keep' });
  const store = freshStore(storage);
  store.load();
  store.reset();
  assert.equal(storage.data.has(KEY), false);
  assert.equal(storage.getItem('other'), 'keep');
  assert.equal(storage.data.size, 1);
});

test('reset against an unreadable store keeps the readonly flag and the data', () => {
  const storage = memoryStorage({ [KEY]: JSON.stringify({ schemaVersion: 99 }) });
  const store = freshStore(storage);
  store.load();
  storage.removeItem = () => {
    throw new Error('blocked');
  };
  store.reset();
  assert.equal(store.status, 'memory');
  assert.deepStrictEqual(json(store.load()), json({
    schemaVersion: 1,
    inventory: [],
    prefs: { diet: '', avoid: [], onboardingDone: false },
    cookLog: [],
  }));
});

test('a successful save after a memory fallback restores writable status', () => {
  let broken = true;
  const backing = memoryStorage();
  const storage = {
    getItem: (key) => {
      if (broken) throw new Error('down');
      return backing.getItem(key);
    },
    setItem: (key, value) => {
      if (broken) throw new Error('down');
      return backing.setItem(key, value);
    },
    removeItem: (key) => backing.removeItem(key),
  };
  const store = freshStore(storage);
  store.load();
  assert.equal(store.status, 'memory');
  broken = false;
  store.save(sampleState());
  assert.equal(store.status, 'ok');
  assert.equal(JSON.parse(backing.getItem(KEY)).inventory.length, 2);
});

// Criterion 5: module-boundary limits.
test('criterion 5: ingredient text is limited to 40 characters', () => {
  const store = freshStore(memoryStorage());
  const long = 'x'.repeat(80);
  const saved = json(store.save({ inventory: [{ name: long }, { name: '   milk   ' }] }));
  assert.equal(saved.inventory[0].name.length, 40);
  assert.equal(saved.inventory[1].name, 'milk');
  assert.equal(store.maxItemLength, 40);
});

test('criterion 5: the inventory is limited to 30 items', () => {
  const store = freshStore(memoryStorage());
  const inventory = Array.from({ length: 45 }, (_, i) => ({ name: `item${i}`, source: 'manual' }));
  const saved = json(store.save({ inventory }));
  assert.equal(saved.inventory.length, 30);
});

test('criterion 5: limits are also applied when a stored record is read', () => {
  const raw = JSON.stringify({
    schemaVersion: 1,
    inventory: Array.from({ length: 40 }, (_, i) => ({ name: `ingredient-${i}-${'y'.repeat(60)}` })),
  });
  const store = freshStore(memoryStorage({ [KEY]: raw }));
  const state = json(store.load());
  assert.equal(state.inventory.length, 30);
  assert.ok(state.inventory.every((item) => item.name.length <= 40));
});

test('criterion 5: names are not truncated into false duplicates', () => {
  const store = freshStore(memoryStorage());
  const name = 'z'.repeat(40);
  const saved = json(store.save({ inventory: [{ name }, { name: `${name}tail` }] }));
  assert.deepStrictEqual(json(saved.inventory.map((item) => item.name)), json([name]));
});

// Criterion 6: optional fields survive a reload.
test('criterion 6: missing or unknown source reads as manual', () => {
  const raw = JSON.stringify({
    schemaVersion: 1,
    inventory: [
      { name: 'eggs' },
      { name: 'milk', source: 'barcode' },
      { name: 'rice', source: 'photo-sim' },
      { name: 'bread', source: 'manual' },
    ],
  });
  const store = freshStore(memoryStorage({ [KEY]: raw }));
  const sources = json(store.load().inventory.map((item) => item.source));
  assert.deepStrictEqual(json(sources), json(['manual', 'manual', 'photo-sim', 'manual']));
});

test('criterion 6: source and recognitionStats survive a reload without a schemaVersion bump', () => {
  const storage = memoryStorage();
  const store = freshStore(storage);
  const state = sampleState();
  state.recognitionStats = { shown: 6, removed: 2, manualAdded: 1 };
  store.save(state);
  assert.equal(JSON.parse(storage.getItem(KEY)).schemaVersion, 1);

  const reloaded = json(freshStore(storage).load());
  assert.equal(reloaded.schemaVersion, 1);
  assert.deepStrictEqual(json(reloaded.inventory.map((item) => item.source)), json(['photo-sim', 'manual']));
  assert.deepStrictEqual(json(reloaded.recognitionStats), json({ shown: 6, removed: 2, manualAdded: 1 }));
  assert.deepStrictEqual(json(reloaded), json(state));
});

test('criterion 6: a record without recognitionStats or source still loads', () => {
  const raw = JSON.stringify({
    schemaVersion: 1,
    inventory: [{ name: 'eggs' }],
    prefs: { diet: '', avoid: [], onboardingDone: false },
    cookLog: [],
  });
  const state = json(freshStore(memoryStorage({ [KEY]: raw })).load());
  assert.deepStrictEqual(json(state.inventory), json([{ name: 'eggs', source: 'manual' }]));
  assert.equal('recognitionStats' in state, false);
});

test('empty state is returned for a key that was never written', () => {
  const store = freshStore(memoryStorage({ other: 'x' }));
  assert.deepStrictEqual(json(store.load()), json({
    schemaVersion: 1,
    inventory: [],
    prefs: { diet: '', avoid: [], onboardingDone: false },
    cookLog: [],
  }));
  assert.equal(store.status, 'ok');
});
