'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const RECOGNIZE_PATH = path.join(ROOT, 'js', 'recognize.js');
const CATALOG_PATH = path.join(ROOT, 'js', 'catalog.js');
const INDEX_PATH = path.join(ROOT, 'index.html');
const FIXTURE_PATH = path.join(__dirname, 'fixtures', 'recognition-result.v1.json');

const SOURCE = fs.readFileSync(RECOGNIZE_PATH, 'utf8');

// Load recognize.js as a classic script in an isolated context, exactly as the
// browser runs it from index.html.
function loadRecognition() {
  const sandbox = vm.createContext({});
  vm.runInContext(SOURCE, sandbox, { filename: 'js/recognize.js' });
  return sandbox.FridgyRecognize;
}

// The catalog vocabulary of DATA-001, read from the module the browser loads.
function cataloVocabulary() {
  const sandbox = vm.createContext({});
  vm.runInContext(fs.readFileSync(CATALOG_PATH, 'utf8'), sandbox, { filename: 'js/catalog.js' });
  const out = new Set();
  const addName = (value) => {
    if (typeof value === 'string') out.add(value.trim().toLowerCase());
  };
  const visit = (node) => {
    if (Array.isArray(node)) { node.forEach(visit); return; }
    if (node && typeof node === 'object') {
      if (typeof node.name === 'string') addName(node.name);
      Object.values(node).forEach(visit);
    }
  };
  visit(sandbox.FridgyCatalog || {});
  return out;
}

// CORE-001 singularization of a recognition name: eggs -> egg, tomatoes -> tomato.
function singularize(name) {
  if (/([^s])oes$/.test(name)) return name.replace(/oes$/, 'o');
  return name.replace(/([^s])s$/, '$1');
}

function isLowerName(name) {
  return typeof name === 'string' && name === name.toLowerCase() && /[a-z]{3}/.test(name);
}

// --- Criterion 0 -----------------------------------------------------------

test('recognize(meta) returns {schemaVersion:1, simulated:true, items:[{name}]}', () => {
  const mod = loadRecognition();
  const result = mod.recognize({ sampleId: 'fridge-door' });
  assert.equal(result.schemaVersion, 1);
  assert.equal(result.simulated, true);
  assert.ok(Array.isArray(result.items));
  assert.deepEqual(Object.keys(result).sort(), ['items', 'schemaVersion', 'simulated']);
  for (const item of result.items) {
    assert.deepEqual(Object.keys(item), ['name']);
    assert.equal(typeof item.name, 'string');
  }
});

test('simulated is always true for every fixture and for missing meta', () => {
  const mod = loadRecognition();
  for (const sampleId of Object.keys(mod.fixtures)) {
    assert.equal(mod.recognize({ sampleId }).simulated, true);
  }
  for (const meta of [undefined, null, {}, { sampleId: 'nope' }, 'x', 42]) {
    assert.equal(mod.recognize(meta).simulated, true);
  }
});

test('the produced result matches the checked-in RecognitionResult v1 fixture', () => {
  const mod = loadRecognition();
  const onDisk = JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf8'));
  // Compare as plain JSON: the vm realm gives the result its own prototypes.
  assert.deepEqual(JSON.parse(JSON.stringify(mod.recognize({ sampleId: 'salad-drawer' }))), onDisk);
});

// --- Criterion 1 -----------------------------------------------------------

test('the same meta always returns the same list', () => {
  const mod = loadRecognition();
  for (const sampleId of Object.keys(mod.fixtures)) {
    const first = JSON.stringify(mod.recognize({ sampleId }));
    for (let i = 0; i < 50; i += 1) {
      assert.equal(JSON.stringify(mod.recognize({ sampleId })), first);
    }
  }
  const unknown = JSON.stringify(mod.recognize({ sampleId: 'unknown-photo' }));
  assert.equal(JSON.stringify(mod.recognize(undefined)), unknown);
  assert.equal(JSON.stringify(mod.recognize({})), unknown);
});

test('at least 3 curated fixtures of 6 to 10 ingredients each', () => {
  const mod = loadRecognition();
  const ids = Object.keys(mod.fixtures);
  assert.ok(ids.length >= 3, `expected >= 3 fixtures, got ${ids.length}`);
  for (const sampleId of ids) {
    const { items } = mod.recognize({ sampleId });
    assert.ok(items.length >= 6 && items.length <= 10, `${sampleId}: ${items.length} items`);
  }
});

test('unknown input falls back to the default fixture', () => {
  const mod = loadRecognition();
  const fallback = mod.recognize({});
  assert.deepEqual(fallback.items, mod.recognize({ sampleId: 'salad-drawer' }).items);
  assert.ok(fallback.items.length >= 6);
});

// --- Criterion 2 -----------------------------------------------------------

test('every name is lower case and at least 3 letters', () => {
  const mod = loadRecognition();
  const metas = Object.keys(mod.fixtures).map((sampleId) => ({ sampleId }));
  metas.push(undefined, {}, { sampleId: 'unknown' });
  for (const meta of metas) {
    for (const { name } of mod.recognize(meta).items) {
      assert.ok(isLowerName(name), `not a lower-case, >= 3 letter name: "${name}"`);
    }
  }
});

// Aliases CORE-001 applies before matching; a recognized item that resolves
// through one of them reaches a recipe even if the alias is not stored itself.
const ALIASES = {
  pasta: 'spaghetti', chilli: 'chili', 'cheddar': 'cheese', yoghurt: 'yogurt',
};

function assertInVocabulary(name, vocabulary, sampleId) {
  const candidates = [name];
  const singular = singularize(name);
  if (singular !== name) candidates.push(singular);
  // Multi-word items may be stored as one phrase or as separate words.
  if (name.includes(' ')) candidates.push(...name.split(' ').map(singularize));
  for (const c of [...candidates]) {
    if (ALIASES[c]) candidates.push(ALIASES[c]);
  }
  const hit = candidates.some((c) => vocabulary.has(c));
  assert.ok(hit, `"${name}" (${sampleId}) is not in the catalog vocabulary`);
}

test('every fixture name cross-checks against the catalog vocabulary', () => {
  const mod = loadRecognition();
  const vocabulary = cataloVocabulary();
  assert.ok(vocabulary.size > 0, 'catalog vocabulary is empty - DATA-001 not present');
  for (const sampleId of Object.keys(mod.fixtures)) {
    for (const { name } of mod.recognize({ sampleId }).items) {
      assertInVocabulary(name, vocabulary, sampleId);
    }
  }
});

// --- Criterion 3 -----------------------------------------------------------

test('recognize.js references none of the network/storage/DOM globals', () => {
  // A future real adapter could slip in fetch/XHR/beacon, storage or DOM
  // access; the simulated module must never reference any of them.
  for (const token of ['fetch', 'XMLHttpRequest', 'sendBeacon', 'localStorage', 'document', 'window']) {
    assert.doesNotMatch(SOURCE, new RegExp(`\\b${token}\\b`), `recognize.js references ${token}`);
  }
});

// --- Criterion 4 -----------------------------------------------------------

test('consume() rejects a result with simulated:false with a visible notice', () => {
  const mod = loadRecognition();
  const rejected = mod.consume({ schemaVersion: 1, simulated: false, items: [{ name: 'eggs' }] });
  assert.equal(rejected.ok, false);
  assert.equal(typeof rejected.notice, 'string');
  assert.ok(rejected.notice.length > 0, 'rejection must carry a visible notice');
});

test('consume() rejects an unknown schemaVersion with a visible notice', () => {
  const mod = loadRecognition();
  const rejected = mod.consume({ schemaVersion: 99, simulated: true, items: [{ name: 'eggs' }] });
  assert.equal(rejected.ok, false);
  assert.equal(typeof rejected.notice, 'string');
  assert.ok(rejected.notice.length > 0, 'rejection must carry a visible notice');
});

test('consume() accepts a valid simulated v1 result', () => {
  const mod = loadRecognition();
  const result = mod.recognize({ sampleId: 'fridge-door' });
  const accepted = mod.consume(result);
  assert.equal(accepted.ok, true);
  assert.equal(accepted.result.schemaVersion, 1);
  assert.equal(accepted.result.simulated, true);
});
