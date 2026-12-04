'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const CATALOG_PATH = path.join(ROOT, 'js/catalog.js');

// Load catalog.js the way index.html does: as a classic script in a bare
// browser-like global, so the module must attach FridgyCatalog on its own.
function loadCatalog() {
  const code = fs.readFileSync(CATALOG_PATH, 'utf8');
  const sandbox = vm.createContext({});
  vm.runInContext(code, sandbox, { filename: 'js/catalog.js' });
  return sandbox.FridgyCatalog;
}

const c = loadCatalog();

test('catalog attaches FridgyCatalog with a recipe list', () => {
  assert.equal(typeof c, 'object');
  assert.ok(Array.isArray(c.recipes));
});

test('criterion 0: at least 30 recipes, 80% at 30 minutes or less, none over 45', () => {
  const recipes = c.recipes;
  assert.ok(recipes.length >= 30, `expected >= 30 recipes, got ${recipes.length}`);
  const fast = recipes.filter((r) => r.minutes <= 30).length;
  assert.ok(fast / recipes.length >= 0.8, `expected >= 80% at <= 30 min, got ${fast}/${recipes.length}`);
  for (const r of recipes) {
    assert.ok(Number.isInteger(r.minutes) && r.minutes > 0, `${r.id}: minutes must be a positive integer`);
    assert.ok(r.minutes <= 45, `${r.id}: ${r.minutes} minutes exceeds 45`);
  }
});

test('criterion 1: every recipe has the full shape with >= 2 steps', () => {
  const ids = new Set();
  for (const r of c.recipes) {
    assert.equal(typeof r.id, 'string', 'id must be a string');
    assert.ok(r.id.length > 0 && !ids.has(r.id), `id "${r.id}" missing or duplicated`);
    ids.add(r.id);

    assert.ok(typeof r.name === 'string' && r.name.trim().length > 0, `${r.id}: name missing`);
    assert.ok(Number.isInteger(r.minutes), `${r.id}: minutes must be an integer`);
    assert.ok(Array.isArray(r.diet), `${r.id}: diet must be an array`);
    assert.ok(Array.isArray(r.avoid), `${r.id}: avoid must be an array`);
    assert.ok(Array.isArray(r.ingredients) && r.ingredients.length > 0, `${r.id}: ingredients missing`);

    for (const ing of r.ingredients) {
      assert.equal(typeof ing, 'object', `${r.id}: ingredient must be an object`);
      assert.ok(typeof ing.name === 'string' && ing.name.trim().length > 0, `${r.id}: ingredient name missing`);
      assert.equal(typeof ing.staple, 'boolean', `${r.id}: ingredient "${ing.name}" needs boolean staple`);
    }

    assert.ok(Array.isArray(r.steps) && r.steps.length >= 2, `${r.id}: needs >= 2 steps`);
    for (const step of r.steps) {
      assert.ok(typeof step === 'string' && step.trim().length > 0, `${r.id}: empty step`);
    }
  }
});

test('criterion 2: diet and avoid values come only from the fixed vocabularies', () => {
  const dietValues = new Set(['vegan', 'vegetarian', 'pescatarian', 'meat']);
  const avoidValues = new Set(['nuts', 'shellfish', 'gluten', 'dairy', 'eggs']);
  for (const r of c.recipes) {
    for (const d of r.diet) {
      assert.ok(dietValues.has(d), `${r.id}: unknown diet "${d}"`);
    }
    for (const a of r.avoid) {
      assert.ok(avoidValues.has(a), `${r.id}: unknown avoid "${a}"`);
    }
  }
});

const STAPLES = new Set(['salt', 'pepper', 'oil', 'water']);
const isStapleName = (name) => name.split(/\s+/).every((t) => STAPLES.has(t));

test('criterion 3: salt, pepper, oil and water are staple, each recipe has >= 2 non-staple', () => {
  for (const r of c.recipes) {
    for (const ing of r.ingredients) {
      if (isStapleName(ing.name)) {
        assert.equal(ing.staple, true, `${r.id}: "${ing.name}" must be staple:true`);
      }
      // A plain oil or pepper is a staple; only a named variety such as
      // sesame oil or bell pepper is a real ingredient.
      if (/^(olive oil|oil|pepper)$/.test(ing.name)) {
        assert.equal(ing.staple, true, `${r.id}: "${ing.name}" must be staple:true`);
      }
    }
    const nonStaple = r.ingredients.filter((ing) => !ing.staple).length;
    assert.ok(nonStaple >= 2, `${r.id}: needs >= 2 non-staple ingredients, got ${nonStaple}`);
  }
});

test('criterion 4: no recipe name or ingredient uses Synergy, hype or AI', () => {
  const banned = /\b(synergy|hype|ai)\b/i;
  for (const r of c.recipes) {
    assert.ok(!banned.test(r.name), `${r.id}: name "${r.name}" hits a banned phrase`);
    for (const ing of r.ingredients) {
      assert.ok(!banned.test(ing.name), `${r.id}: ingredient "${ing.name}" hits a banned phrase`);
    }
  }
});

test('criterion 5: at least 8 recipes at 15 minutes or less', () => {
  const quick = c.recipes.filter((r) => r.minutes <= 15).length;
  assert.ok(quick >= 8, `expected >= 8 recipes at <= 15 min, got ${quick}`);
});
