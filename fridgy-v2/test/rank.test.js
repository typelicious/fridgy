'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const MATCH_JS = path.join(ROOT, 'js', 'match.js');
const CATALOG_JS = path.join(ROOT, 'js', 'catalog.js');

// Loads js/catalog.js then js/match.js into one bare context, the order
// index.html uses. Nothing but ECMAScript globals exists there.
function loadCore() {
  const context = vm.createContext({});
  vm.runInContext(fs.readFileSync(CATALOG_JS, 'utf8'), context, { filename: 'catalog.js' });
  vm.runInContext(fs.readFileSync(MATCH_JS, 'utf8'), context, { filename: 'match.js' });
  assert.equal(typeof context.FridgyCore.rank, 'function', 'FridgyCore.rank must be a function');
  return { rank: context.FridgyCore.rank, catalog: context.FridgyCatalog };
}

function inventory(names) {
  return names.map((name) => ({ name }));
}

// The five discovery fridges named in the CORE-002 criteria.
const DISCOVERY = [
  ['eggs', 'cherry tomatoes', 'onion', 'rice', 'cheddar'],
  ['eggs', 'milk', 'butter', 'cheese', 'spinach'],
  ['pasta', 'garlic', 'chilli flakes', 'olive oil', 'parsley'],
  ['chicken breast', 'yoghurt', 'lemon', 'carrots', 'potatoes'],
  ['a', 'b', 'c', 'd', 'e'],
];

const EXPECTED_TOP = [
  ['fridge-raid-omelette', 5],
  null,
  ['garlic-chili-spaghetti', 3],
  null,
  null,
];

const EPS = 1e-9;
const OUTPUT_FIELDS = ['id', 'have', 'missing', 'staplesAssumed', 'coverage', 'minutes'];

/* The v1-revision ordering the time cap must reproduce: coverage desc,
 * minutes asc, missing asc, then id. Used by criterion 7's equivalence check. */
function referenceOrder(rank, inv, prefs, catalog) {
  const copy = Object.assign({}, prefs || {});
  delete copy.maxMinutes;
  return rank(inv, copy, catalog).map((r) => r.id);
}

test('criterion 0: at most 10 recipes, >= 1 matched non-staple, sorted by coverage, minutes, missing, id', () => {
  const { rank, catalog } = loadCore();
  for (const fridge of DISCOVERY) {
    const results = rank(inventory(fridge), {}, catalog);
    assert.ok(Array.isArray(results), 'rank must return an array');
    assert.ok(results.length <= 10, `fridge ${fridge.join('/')}: ${results.length} results exceed 10`);
    for (const r of results) {
      assert.ok(r.have.length >= 1, `${r.id}: must have >= 1 matched non-staple ingredient`);
    }
    for (let i = 1; i < results.length; i++) {
      const a = results[i - 1];
      const b = results[i];
      const byCoverage = b.coverage - a.coverage;
      if (Math.abs(byCoverage) > EPS) {
        assert.ok(byCoverage < 0, `${a.id} (${a.coverage}) must sort before ${b.id} (${b.coverage}) by coverage`);
        continue;
      }
      if (a.minutes !== b.minutes) {
        assert.ok(a.minutes < b.minutes, `${a.id}/${a.minutes} must sort before ${b.id}/${b.minutes}`);
        continue;
      }
      if (a.missing.length !== b.missing.length) {
        assert.ok(a.missing.length < b.missing.length, `${a.id} must sort before ${b.id} by missing count`);
        continue;
      }
      assert.ok(a.id < b.id, `${a.id} must sort before ${b.id} by id`);
    }
  }
});

test('criterion 1: each result carries have, missing, staplesAssumed, coverage and minutes', () => {
  const { rank, catalog } = loadCore();
  const results = rank(inventory(DISCOVERY[0]), {}, catalog);
  assert.ok(results.length > 0);
  const byId = new Map(catalog.recipes.map((r) => [r.id, r]));
  for (const r of results) {
    assert.deepEqual(Object.keys(r).sort(), OUTPUT_FIELDS.slice().sort(), `${r.id}: exact output fields`);
    const recipe = byId.get(r.id);
    assert.ok(recipe, `${r.id}: result id must name a catalog recipe`);
    assert.ok(Array.isArray(r.have) && Array.isArray(r.missing) && Array.isArray(r.staplesAssumed), `${r.id}: lists`);
    for (const name of r.have) {
      const ing = recipe.ingredients.find((i) => i.name === name);
      assert.ok(ing && !ing.staple, `${r.id}: have "${name}" must be a non-staple recipe ingredient`);
    }
    for (const name of r.staplesAssumed) {
      const ing = recipe.ingredients.find((i) => i.name === name);
      assert.ok(ing && ing.staple, `${r.id}: staplesAssumed "${name}" must be a staple recipe ingredient`);
    }
    for (const name of r.missing) {
      const ing = recipe.ingredients.find((i) => i.name === name);
      assert.ok(ing && !ing.staple, `${r.id}: missing "${name}" must be a non-staple recipe ingredient`);
    }
    const nonStaple = recipe.ingredients.filter((i) => !i.staple).map((i) => i.name);
    assert.equal(r.have.length + r.missing.length, nonStaple.length, `${r.id}: have + missing covers every non-staple`);
    assert.ok(Math.abs(r.coverage - r.have.length / nonStaple.length) < EPS, `${r.id}: coverage = have/total non-staple`);
    assert.ok(r.coverage > 0 && r.coverage <= 1, `${r.id}: coverage in (0, 1]`);
    assert.equal(r.minutes, recipe.minutes, `${r.id}: minutes mirror the recipe`);
  }
});

test('criterion 2: no hype or random value is used anywhere in the core block', () => {
  const source = fs.readFileSync(MATCH_JS, 'utf8');
  const hits = [];
  for (const pattern of [/hype/gi, /Math\s*\.\s*random/g]) {
    for (const m of source.matchAll(pattern)) {
      const line = source.slice(0, m.index).split('\n').length;
      hits.push(`${pattern}:${line}:${JSON.stringify(m[0])}`);
    }
  }
  assert.deepEqual(hits, [], `core block must not use hype or a random value: ${hits.join(', ')}`);
});

test('criterion 3: diet and avoid preferences filter as specified, no prefs filters nothing', () => {
  const { rank, catalog } = loadCore();
  const wide = inventory(['eggs', 'milk', 'butter', 'cheese', 'spinach', 'tomato', 'chicken breast', 'peanut butter', 'rice', 'bread']);

  const vegan = rank(wide, { diet: 'vegan' }, catalog);
  assert.ok(vegan.length > 0, 'vegan filter must keep vegan recipes');
  const byId = new Map(catalog.recipes.map((r) => [r.id, r]));
  for (const r of vegan) {
    assert.ok(byId.get(r.id).diet.includes('vegan'), `${r.id}: diet must be vegan only`);
  }

  const noNuts = rank(wide, { avoid: ['nuts'] }, catalog);
  assert.ok(noNuts.length > 0);
  for (const r of noNuts) {
    assert.ok(!byId.get(r.id).avoid.includes('nuts'), `${r.id}: must not carry nuts`);
  }
  assert.ok(noNuts.some((r) => byId.get(r.id).avoid.includes('nuts') === false), 'a non-nuts recipe survives the nuts filter');
  const allNutsIds = catalog.recipes.filter((r) => r.avoid.includes('nuts')).map((r) => r.id);
  assert.ok(allNutsIds.length > 0, 'catalog must carry at least one nuts recipe for this fixture');
  for (const id of noNuts.map((r) => r.id)) assert.ok(!allNutsIds.includes(id), `${id} must be filtered out`);

  const unfiltered = rank(wide, {}, catalog);
  assert.ok(unfiltered.length <= 10, 'no prefs keeps the 10-result cap');
  const veganIds = new Set(vegan.map((r) => r.id));
  const allIds = new Set(unfiltered.map((r) => r.id));
  const removedByDiet = [...allIds].filter((id) => !veganIds.has(id));
  assert.ok(removedByDiet.length > 0, 'vegan filter must remove non-vegan recipes that the unfiltered ranking keeps');
  assert.ok(unfiltered.length >= vegan.length, 'no prefs must not remove recipes the vegan filter keeps');

  const none = rank(inventory(['a', 'b', 'c']), {}, catalog);
  assert.equal(none.length, 0, 'no recipe matches a,b,c');
});

test('criterion 4: the five discovery fridges are deterministic and the fifth is empty', () => {
  const { rank, catalog } = loadCore();
  for (const fridge of DISCOVERY) {
    const inv = inventory(fridge);
    const first = JSON.stringify(rank(inv, {}, catalog));
    for (let i = 0; i < 100; i++) {
      assert.equal(JSON.stringify(rank(inventory(fridge), {}, catalog)), first, `fridge ${fridge.join('/')} must be identical on call ${i + 1}`);
    }
  }
  assert.equal(rank(inventory(DISCOVERY[4]), {}, catalog).length, 0, 'the a,b,c,d,e fridge returns an empty list');
});

test('criterion 5: Fridge-Raid Omelette in the top 5 for fridge 1, Garlic Chili Spaghetti in the top 3 for fridge 3', () => {
  const { rank, catalog } = loadCore();
  for (let i = 0; i < EXPECTED_TOP.length; i++) {
    const [id, limit] = EXPECTED_TOP[i] || [null, 0];
    const ids = rank(inventory(DISCOVERY[i]), {}, catalog).map((r) => r.id);
    if (!id) continue;
    const at = ids.indexOf(id);
    assert.ok(at !== -1, `fridge ${i + 1}: ${id} must be present, got ${ids.join(', ')}`);
    assert.ok(at < limit, `fridge ${i + 1}: ${id} must be in the top ${limit}, found at position ${at + 1}`);
  }
});

test('criterion 6: maxMinutes removes longer recipes and no result exceeds it', () => {
  const { rank, catalog } = loadCore();
  const inv = inventory(['eggs', 'milk', 'butter', 'cheese', 'spinach', 'tomato', 'chicken breast', 'peanut butter', 'rice', 'bread']);
  for (const cap of [10, 15, 20, 25]) {
    for (const r of rank(inv, {}, catalog, { maxMinutes: cap })) {
      assert.ok(r.minutes <= cap, `${r.id}: ${r.minutes} minutes exceeds maxMinutes ${cap}`);
    }
  }
  assert.equal(rank(inv, {}, catalog, { maxMinutes: 45 }).length, rank(inv, {}, catalog).length, '45 is not a cap');
});

test('criterion 7: omitted or 45 maxMinutes equals the uncapped ranking; cap is not a score and not in prefs', () => {
  const { rank, catalog } = loadCore();
  for (const fridge of DISCOVERY) {
    const inv = inventory(fridge);
    const base = referenceOrder(rank, inv, {}, catalog);
    assert.deepEqual(rank(inv, {}, catalog).map((r) => r.id), base, `fridge ${fridge.join('/')}: omitted maxMinutes`);
    assert.deepEqual(rank(inv, {}, catalog, { maxMinutes: 45 }).map((r) => r.id), base, `fridge ${fridge.join('/')}: 45`);
    for (const r of rank(inv, {}, catalog, { maxMinutes: 30 })) {
      assert.deepEqual(Object.keys(r).sort(), OUTPUT_FIELDS.slice().sort(), `${r.id}: cap adds no score field`);
    }
    const prefs = { maxMinutes: 10 };
    assert.deepEqual(rank(inv, prefs, catalog).map((r) => r.id), rank(inv, {}, catalog).map((r) => r.id), `fridge ${fridge.join('/')}: maxMinutes in prefs is ignored (a filter, not a score)`);
    assert.deepEqual(prefs, { maxMinutes: 10 }, 'rank must not mutate prefs');
  }
});
