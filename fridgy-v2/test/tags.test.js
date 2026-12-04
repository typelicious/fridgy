'use strict';

// DATA-002: the avoid and diet tags must agree with the ingredient lists.
//
// The keyword table below is the trust boundary. Ingredient names are matched
// on lowercase word boundaries, singular and plural, so that "walnuts" is a
// nut while "nutmeg" is not, and "eggplant" is not an egg.
//
// Tag scope: a keyword hit must carry the matching avoid tag. A recipe that
// already carries the tag is skipped by the tag check, so tags are checked for
// agreement, never for silent extension of the risk a recipe states.
//
// Diet scope: vegan means no meat, fish, dairy or egg ingredients, period. A
// named plant swap such as "oat milk" is not dairy. Vegetarian means no meat
// and no fish; a recipe that states a fish, dairy or egg risk in its avoid
// list is honoured, because that tag is the user's warning.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const CATALOG_PATH = path.join(ROOT, 'js/catalog.js');

function loadCatalog() {
  const code = fs.readFileSync(CATALOG_PATH, 'utf8');
  const sandbox = vm.createContext({});
  vm.runInContext(code, sandbox, { filename: 'js/catalog.js' });
  return sandbox.FridgyCatalog;
}

const c = loadCatalog();

// Matches one of the given words at a word boundary, optionally plural.
function words(list) {
  const body = list.map((w) => w.replace(/ /g, '\\s+')).join('|');
  return new RegExp(`\\b(${body})s?\\b`, 'i');
}

const EGG = words(['egg']);
const NOT_EGG = words(['eggplant', 'aubergine']);
const DAIRY = words(['milk', 'cheese', 'butter', 'cream', 'yoghurt', 'yogurt']);
const SHELLFISH = words(['prawn', 'shrimp', 'mussel', 'squid']);
const MEAT = words([
  'chicken', 'beef', 'pork', 'lamb', 'bacon', 'ham', 'sausage', 'turkey',
  'duck', 'veal', 'mince', 'steak', 'chorizo', 'pancetta',
]);
const FISH = words([
  'fish', 'tuna', 'salmon', 'sardine', 'cod', 'haddock', 'anchovy',
  'mackerel', 'trout', 'prawn', 'shrimp', 'mussel', 'squid',
]);

const KEYWORDS = {
  nuts: words(['nut', 'almond', 'walnut', 'chestnut', 'peanut']),
  shellfish: SHELLFISH,
  gluten: words(['flour', 'pasta', 'bread', 'couscous']),
  dairy: DAIRY,
  eggs: EGG,
};

// Names contain the keyword but are a different food.
const EXCEPTIONS = {
  nuts: null,
  shellfish: null,
  gluten: null,
  // Named plant swaps and nut/fruit butters are not the animal product.
  dairy: /\b(oat|coconut|almond|soy|soya|plant)\s+(milk|cream|butter|yoghurt|yogurt|cheese)\b|\b(peanut|nut|apple)\s+butter\b|\bmargarine\b/i,
  eggs: NOT_EGG,
};

const isHit = (name, tag) => {
  const ex = EXCEPTIONS[tag];
  if (ex && ex.test(name)) return false;
  return KEYWORDS[tag].test(name);
};

const isDairy = (name) => isHit(name, 'dairy');
const isEgg = (name) => isHit(name, 'eggs');

test('criterion 0: every nuts, shellfish, gluten, dairy or egg hit carries the avoid tag', () => {
  const failures = [];
  for (const r of c.recipes) {
    for (const tag of Object.keys(KEYWORDS)) {
      if (r.avoid.includes(tag)) continue;
      for (const ing of r.ingredients.filter((x) => isHit(x.name, tag))) {
        failures.push(`${r.id}: "${ing.name}" needs avoid:${tag}`);
      }
    }
  }
  assert.deepEqual(failures, [], failures.join('\n'));
});

test('criterion 1: vegan recipes have no meat, fish, dairy or egg ingredient', () => {
  const failures = [];
  for (const r of c.recipes) {
    if (!r.diet.includes('vegan')) continue;
    // A vegan tag claims the whole plate, so it overrides any avoid tag.
    for (const ing of r.ingredients) {
      if (MEAT.test(ing.name)) failures.push(`${r.id}: vegan recipe has meat "${ing.name}"`);
      if (FISH.test(ing.name)) failures.push(`${r.id}: vegan recipe has fish "${ing.name}"`);
      if (isDairy(ing.name)) failures.push(`${r.id}: vegan recipe has dairy "${ing.name}"`);
      if (isEgg(ing.name)) failures.push(`${r.id}: vegan recipe has egg "${ing.name}"`);
    }
  }
  assert.deepEqual(failures, [], failures.join('\n'));
});

test('criterion 1: vegetarian recipes have no meat or fish ingredient', () => {
  const failures = [];
  for (const r of c.recipes) {
    if (!r.diet.includes('vegetarian')) continue;
    // A stated risk is the user's warning; only untagged risks are misfiled.
    const risky = new Set(r.avoid);
    for (const ing of r.ingredients) {
      if (MEAT.test(ing.name)) failures.push(`${r.id}: vegetarian recipe has meat "${ing.name}"`);
      if (FISH.test(ing.name) && !risky.has('shellfish')) {
        failures.push(`${r.id}: vegetarian recipe has fish "${ing.name}"`);
      }
      if (isDairy(ing.name) && !risky.has('dairy')) {
        failures.push(`${r.id}: vegetarian recipe has dairy "${ing.name}" without a dairy tag`);
      }
      if (isEgg(ing.name) && !risky.has('eggs')) {
        failures.push(`${r.id}: vegetarian recipe has egg "${ing.name}" without an eggs tag`);
      }
    }
  }
  assert.deepEqual(failures, [], failures.join('\n'));
});

test('the keyword table itself: obvious hits and near-misses', () => {
  assert.ok(isHit('walnuts', 'nuts'));
  assert.ok(isHit('peanuts', 'nuts'));
  assert.ok(!isHit('nutmeg', 'nuts'));
  assert.ok(isHit('shrimp', 'shellfish'));
  assert.ok(!isHit('spaghetti', 'gluten'), 'spaghetti is pasta, not in the keyword table');
  assert.ok(!isHit('eggplant', 'eggs'));
  assert.ok(isHit('yoghurt', 'dairy'));
  assert.ok(!isHit('oat milk', 'dairy'));
});
