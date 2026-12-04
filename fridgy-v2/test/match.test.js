'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const V2_ROOT = path.join(__dirname, '..');
const MATCH_JS = path.join(V2_ROOT, 'js', 'match.js');

/* A vocabulary that mirrors the v1 ingredients, used when DATA-001 has not landed yet. */
const REFERENCE_VOCABULARY = [
  'spaghetti', 'penne', 'rice', 'quinoa', 'couscous', 'flour', 'bread',
  'egg', 'milk', 'butter', 'cheese', 'cheddar', 'yogurt', 'yoghurt', 'cream', 'cream cheese',
  'egg', 'chicken breast', 'chicken', 'ham', 'bacon', 'mince', 'tuna', 'salmon', 'shrimp', 'prawn', 'mussels',
  'tomato', 'cherry tomatoes', 'red pepper', 'bell pepper', 'courgette', 'zucchini', 'aubergine', 'eggplant',
  'onion', 'garlic', 'spinach', 'kale', 'carrot', 'potato', 'lemon', 'lime', 'parsley', 'basil', 'thyme', 'mint',
  'olive oil', 'chili flakes', 'black pepper', 'cumin', 'paprika', 'honey', 'mustard', 'soy sauce',
  'almond', 'walnut', 'peanut butter', 'coconut milk', 'tofu', 'chickpeas', 'lentils',
];

/* Mirrors v1: substring test over both names. Used only for the red proof. */
function v1Matches(userItem, ingredientName) {
  const a = String(userItem).toLowerCase().trim();
  const b = String(ingredientName).toLowerCase().trim();
  return a !== '' && b !== '' && (a.includes(b) || b.includes(a));
}

/* Loads the shipped catalog from js/catalog.js if DATA-001 has replaced the placeholder. */
function realCatalogIngredients() {
  const code = fs.readFileSync(path.join(V2_ROOT, 'js', 'catalog.js'), 'utf8');
  const sandbox = vm.createContext({});
  vm.runInContext(code, sandbox, { filename: 'catalog.js' });
  const catalog = sandbox.FridgyCatalog;
  const recipes = Array.isArray(catalog) ? catalog : catalog && catalog.recipes;
  if (!Array.isArray(recipes) || recipes.length === 0) return null;
  const names = [];
  for (const recipe of recipes) {
    for (const ingredient of recipe.ingredients || []) names.push(ingredient.name);
  }
  return names;
}

function catalogVariants() {
  const vocabularies = [{ label: 'reference vocabulary', names: REFERENCE_VOCABULARY }];
  const real = realCatalogIngredients();
  if (real) vocabularies.push({ label: 'shipped catalog', names: real });
  return vocabularies;
}

/* Evaluates js/match.js in a fresh context that has nothing but its own globals. */
function loadMatch() {
  const context = vm.createContext({});
  vm.runInContext(fs.readFileSync(MATCH_JS, 'utf8'), context, { filename: 'match.js' });
  return context.FridgyCore;
}

test('match is pure: it loads in a bare vm context without DOM, storage or globals', () => {
  const fresh = vm.createContext({});
  vm.runInContext(fs.readFileSync(MATCH_JS, 'utf8'), fresh, { filename: 'match.js' });
  for (const name of ['window', 'document', 'localStorage', 'fetch', 'XMLHttpRequest', 'Storage']) {
    assert.equal(vm.runInContext(`typeof ${name}`, fresh), 'undefined', `${name} must not exist in a bare vm context`);
  }
  assert.equal(fresh.FridgyCore.match('eggs', 'egg'), true);
  assert.equal(fresh.FridgyCore.match('eggs', 'egg'), true, 'repeat calls are identical');
});

test('match lowercases, trims and strips punctuation', () => {
  const { match } = loadMatch();
  assert.equal(match('  EGGS  ', 'egg'), true);
  assert.equal(match('Tomatoes.', 'tomato'), true);
  assert.equal(match('olive oil!', 'olive oil'), true);
  assert.equal(match('(garlic)', 'garlic'), true);
  assert.equal(match('', 'egg'), false);
  assert.equal(match('   ', 'egg'), false);
  assert.equal(match('!!!', 'egg'), false);
});

test('match singularizes with an explicit exception list', () => {
  const { match } = loadMatch();
  assert.equal(match('eggs', 'egg'), true);
  assert.equal(match('egg', 'eggs'), true);
  assert.equal(match('tomatoes', 'tomato'), true);
  assert.equal(match('potatoes', 'potato'), true);
  assert.equal(match('anchovies', 'anchovy'), true);
  assert.equal(match('onions', 'onion'), true);
  assert.equal(match('carrots', 'carrot'), true);
  assert.equal(match('lentil', 'lentils'), true);
});

test('one token set must be a subset of the other and every token needs >= 3 characters', () => {
  const { match } = loadMatch();
  assert.equal(match('cherry tomatoes', 'tomato'), true, 'ingredient tokens are a subset of the item');
  assert.equal(match('chicken breast', 'chicken'), true, 'item tokens are a subset of the ingredient');
  assert.equal(match('cream cheese', 'cheese'), true);
  assert.equal(match('ab', 'carrot'), false, 'two-letter item token is rejected');
  assert.equal(match('chickpeas', 'egg'), false, 'two-letter ingredient token is rejected');
  assert.equal(match('carrot', 'carrot go'), false, 'a two-letter token on the ingredient side rejects the pair');
  assert.equal(match('milk', 'coconut milk'), true);
  assert.equal(match('butter', 'peanut butter'), true);
  assert.equal(match('rice', 'rice vinegar'), true);
  assert.equal(match('tomato', 'cherry tomatoes'), true);
});

test('alias map covers pasta, chilli, chili flakes, cheddar, yoghurt and bare pepper', () => {
  const { match } = loadMatch();
  assert.equal(match('pasta', 'spaghetti'), true);
  assert.equal(match('pasta', 'penne'), false, 'pasta maps to spaghetti, not to every pasta shape');
  assert.equal(match('chilli', 'chili flakes'), true);
  assert.equal(match('chili', 'chili flakes'), true);
  assert.equal(match('chili flakes', 'chili'), true);
  assert.equal(match('chilli flakes', 'chili'), true);
  assert.equal(match('cheddar', 'cheese'), true);
  assert.equal(match('cheddar', 'cheddar cheese'), true);
  assert.equal(match('yoghurt', 'yogurt'), true);
  assert.equal(match('yogurt', 'yoghurt'), true);
  assert.equal(match('pepper', 'black pepper'), true);
  assert.equal(match('black pepper', 'pepper'), true);
});

test('fixture: a,b,c,d,e match zero ingredients (and v1 would match many)', () => {
  for (const { label, names } of catalogVariants()) {
    const { match } = loadMatch();
    for (const letter of ['a', 'b', 'c', 'd', 'e']) {
      const hits = names.filter((name) => match(letter, name));
      assert.deepEqual(hits, [], `${label}: "${letter}" must match nothing, hit ${hits.join(', ')}`);
    }
  }
  const v1Hits = REFERENCE_VOCABULARY.filter((name) => v1Matches('e', name));
  assert.ok(v1Hits.length > 1, 'red proof: the v1 substring matcher matches several ingredients for "e"');
});

test('fixture: pepper is not bell or red pepper; cherry tomatoes matches tomato', () => {
  for (const { label, names } of catalogVariants()) {
    const { match } = loadMatch();
    assert.equal(names.some((n) => /bell pepper/i.test(n)), true, `${label} must contain bell pepper`);
    assert.equal(match('pepper', 'bell pepper'), false, `${label}: pepper vs bell pepper`);
    assert.equal(match('bell pepper', 'pepper'), false, `${label}: bell pepper vs pepper`);
    assert.equal(match('pepper', 'red pepper'), false, `${label}: pepper vs red pepper`);
    assert.equal(match('cherry tomatoes', 'tomato'), true, `${label}: cherry tomatoes vs tomato`);
  }
});

test('match never throws on unexpected input types', () => {
  const { match } = loadMatch();
  for (const value of [null, undefined, 42, {}, []]) {
    assert.equal(match(value, 'egg'), false);
    assert.equal(match('egg', value), false);
  }
});
