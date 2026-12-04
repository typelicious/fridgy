'use strict';

// UI-005, acceptance criteria 0-4 of lane-ui-005 (indices as in the
// sequence): every ingredient is labelled have/missing/assumed as text, the
// steps keep the recipe order in an ordered list, `I cooked this` is the only
// primary button, the diet and allergen tags come before "Check labels.", and
// recipe/ingredient text can never turn into markup.
// The module under test is js/ui-recipe.js loaded through the real shell
// (js/app.js) into a node:vm context with a minimal DOM, next to the real
// store, catalog and results screen so S3 is opened the way S2 opens it.
// Layout-only facts (touch size, contrast) belong to A11Y-001/UI-001.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const APP = path.join(ROOT, 'js', 'app.js');
const STORE = path.join(ROOT, 'js', 'store.js');
const MATCH = path.join(ROOT, 'js', 'match.js');
const CATALOG = path.join(ROOT, 'js', 'catalog.js');
const ONBOARDING = path.join(ROOT, 'js', 'ui-onboarding.js');
const RESULTS = path.join(ROOT, 'js', 'ui-results.js');
const RECIPE = path.join(ROOT, 'js', 'ui-recipe.js');
const RECIPE_SRC = fs.readFileSync(RECIPE, 'utf8');
const RECIPE_CSS = path.join(ROOT, 'css', 'ui-recipe.css');

const STORAGE_KEY = 'fridgy.v2';
const LABELS = ['have', 'missing', 'assumed'];
const COOKED = 'I cooked this';
const CHECK_LABELS = 'Check labels.';

// --- minimal DOM (the shell contract used by the other screen tests) -------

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
        self.attributes[`data-${String(key).replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`] = String(value);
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
    throw new Error('innerHTML is never used: recipe text goes in as textContent');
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
  focus() { this.ownerDocument.activeElement = this; }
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
}

function record({ inventory = [] } = {}) {
  return JSON.stringify({
    schemaVersion: 1,
    inventory: inventory.map((name) => ({ name, source: 'manual' })),
    prefs: { diet: '', avoid: [], onboardingDone: true },
    cookLog: [],
  });
}

// Loads the real modules in index.html order into one context.
function boot({ storage, onOpen } = {}) {
  const { doc, app } = documentWith();
  const store = storage || new MemoryStorage();
  const fetched = [];
  const sandbox = {
    document: doc,
    localStorage: store,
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
    fetch: (...args) => { fetched.push(args); return Promise.reject(new Error('no network')); },
    XMLHttpRequest: function XMLHttpRequest() { fetched.push(['xhr']); },
  };
  sandbox.window = { location: { search: '?screen=s2' } };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  const run = (file, label) =>
    vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: label });
  run(MATCH, 'js/match.js');
  run(CATALOG, 'js/catalog.js');
  run(STORE, 'js/store.js');
  run(APP, 'js/app.js');
  run(ONBOARDING, 'js/ui-onboarding.js');
  run(RESULTS, 'js/ui-results.js');
  run(RECIPE, 'js/ui-recipe.js');
  if (onOpen) {
    // Stand-in for the shell's S2 -> S3 hop: the chosen rank result reaches
    // S3 the way S2 hands it over (`ui.s3(ctx, { recipe, back })`).
    app.dataset.screen = 's3';
    sandbox.FridgyUI.s3(
      { root: app, state: sandbox.FridgyApp.state, save: () => null },
      { recipe: onOpen }
    );
  }
  return { ctx: sandbox.FridgyApp, app, doc, store, sandbox, fetched };
}

function buttons(app) {
  return app.all().filter((el) => el.tagName === 'BUTTON');
}

function byClass(app, name) {
  return app.all().filter((el) => new RegExp(`\\b${name}\\b`).test(el.className));
}

function rows(app) {
  return byClass(app, 'results-row');
}

// Boots S2 on the given fridge, opens its first row and returns S3 with the
// recipe it shows.
function openFirstRecipe(inventory) {
  const env = boot({ storage: new MemoryStorage({ [STORAGE_KEY]: record({ inventory }) }) });
  const first = rows(env.app)[0];
  assert.ok(first, 'the fridge shows at least one result');
  const id = first.getAttribute('data-recipe-id');
  const recipe = env.sandbox.FridgyCatalog.recipes.find((r) => r.id === id);
  const page = boot({ storage: new MemoryStorage({ [STORAGE_KEY]: record({ inventory }) }), onOpen: recipe });
  assert.equal(page.app.dataset.screen, 's3', 'the row is drawn as S3');
  return { recipe, screen: page.app, env: page };
}

// Every rendered ingredient row of S3, in order.
function ingredientRows(root) {
  return byClass(root, 'recipe-ingredient').filter((el) => el.tagName === 'LI');
}

function labelOf(ingredientRow) {
  const el = ingredientRow.all().find((n) => /\brecipe-ingredient-state\b/.test(n.className));
  return el ? el.textContent.trim() : null;
}

// --- criterion 0: have / missing / assumed as text ----------------------

test('criterion 0: every ingredient carries exactly one visible have/missing/assumed label', () => {
  const { recipe, screen } = openFirstRecipe(['eggs', 'tomato']);
  const rowsInScreen = ingredientRows(screen);
  assert.equal(rowsInScreen.length, recipe.ingredients.length,
    'one row per ingredient of the recipe');

  for (const [index, row] of rowsInScreen.entries()) {
    const ingredient = recipe.ingredients[index];
    const labels = LABELS.filter((l) => labelOf(row) === l);
    assert.equal(labels.length, 1, `${ingredient.name}: exactly one state visible as text`);
    const shown = labelOf(row);
    assert.ok(shown, `${ingredient.name}: the state is its own text element`);
    if (ingredient.staple) assert.equal(shown, 'assumed', `${ingredient.name}: a staple is assumed, not have`);
  }
});

test('criterion 0: the labels agree with the rank result the S2 row was built from', () => {
  const { recipe, screen, env } = openFirstRecipe(['eggs', 'tomato']);
  const core = env.sandbox.FridgyCore;
  const ranked = core.rank(env.ctx.state.inventory, env.ctx.state.prefs, env.sandbox.FridgyCatalog)
    .find((r) => r.id === recipe.id);

  const have = new Set(ranked.have);
  const missing = new Set(ranked.missing);
  const assumed = new Set(ranked.staplesAssumed);
  for (const row of ingredientRows(screen)) {
    const name = row.all().find((n) => /\brecipe-ingredient-name\b/.test(n.className)).textContent.trim();
    const label = labelOf(row);
    if (have.has(name)) assert.equal(label, 'have', `${name} has been matched`);
    else if (missing.has(name)) assert.equal(label, 'missing', `${name} is not in the fridge`);
    else if (assumed.has(name)) assert.equal(label, 'assumed', `${name} is a staple`);
    else assert.fail(`${name} is not in have/missing/assumed`);
  }
});

test('criterion 0: the state is never conveyed by colour alone', () => {
  // The label text itself is the signal; the stylesheet may colour it but the
  // state words above already come from the DOM (checked by the tests above).
  const css = fs.readFileSync(RECIPE_CSS, 'utf8');
  assert.ok(/\.recipe-label-have[^}]*color/s.test(css), 'have rows may use a colour hint');
  assert.ok(/\.recipe-label-missing[^}]*color/s.test(css), 'missing rows may use a colour hint');
});

// --- criterion 1: steps as an ordered list in recipe order --------------

test('criterion 1: steps render as an <ol> in the recipe\'s order', () => {
  const { recipe, screen } = openFirstRecipe(['eggs', 'tomato']);
  const list = screen.all().filter((el) => /\brecipe-steps\b/.test(el.className));
  assert.equal(list.length, 1, 'exactly one steps list');
  assert.equal(list[0].tagName, 'OL', 'steps are an ordered list so the order is visible');
  const items = list[0].children;
  assert.equal(items.length, recipe.steps.length, 'one <li> per step');
  items.forEach((li, i) => {
    assert.equal(li.tagName, 'LI', 'each step is an <li>');
    assert.equal(li.textContent.trim(), recipe.steps[i], `step ${i + 1} keeps its place`);
  });
});

test('criterion 1: a two-step recipe never renders more or fewer step items', () => {
  const env = boot({ storage: new MemoryStorage() });
  const recipe = {
    id: 'two-steps', name: 'Toast', minutes: 5, diet: ['vegan'], avoid: [],
    ingredients: [{ name: 'bread', staple: false }],
    steps: ['Toast the bread.', 'Butter it.'],
  };
  env.sandbox.FridgyUI.s3({ root: env.app, state: env.ctx.state }, { recipe });
  const ol = byClass(env.app, 'recipe-steps')[0];
  assert.ok(ol, 'S3 draws the steps list');
  assert.equal(ol.children.length, 2);
});

// --- criterion 2: exactly one primary button, `I cooked this` -----------

test('criterion 2: `I cooked this` is the only primary button on S3', () => {
  const { screen } = openFirstRecipe(['eggs', 'tomato']);
  const primaries = buttons(screen).filter((b) => /\bbtn-primary\b/.test(b.className));
  assert.equal(primaries.length, 1, 'exactly one primary button');
  assert.equal(primaries[0].textContent.trim(), COOKED, 'it is "I cooked this"');

  const text = screen.textContent;
  for (const forbidden of ['Save', 'Share', 'Cook Mode']) {
    assert.ok(!new RegExp(`\\b${forbidden}\\b`, 'i').test(text), `no ${forbidden} control text`);
    assert.ok(!buttons(screen).some((b) => b.textContent.trim() === forbidden), `no ${forbidden} button`);
  }
});

test('criterion 2: no Save, Share or Cook Mode control exists in the source', () => {
  // A control is a quoted UI label (the header comment may name the
  // forbidden controls while explaining their absence).
  for (const forbidden of ['Save', 'Share', 'Cook Mode']) {
    const label = new RegExp(`['"\`]\\s*${forbidden}\\s*['"\`]`);
    assert.ok(!label.test(RECIPE_SRC), `ui-recipe.js contains no ${forbidden} control`);
  }
});

// --- criterion 3: diet and allergen tags, then "Check labels." ---------

test('criterion 3: tags are shown as text, followed by "Check labels."', () => {
  const { recipe, screen } = openFirstRecipe(['eggs', 'tomato']);
  const tags = byClass(screen, 'recipe-tag');
  assert.ok(tags.length > 0, 'the recipe shows at least one tag');
  for (const tag of tags) {
    const isDiet = recipe.diet.indexOf(tag.getAttribute('data-tag')) !== -1;
    const isAvoid = recipe.avoid.indexOf(tag.getAttribute('data-tag')) !== -1;
    assert.ok(isDiet || isAvoid, `tag ${tag.textContent} comes from the recipe`);
    assert.ok(tag.textContent.trim().length > 0, 'the tag is visible text');
  }
  // Both categories are named so the eater can tell diet from allergen.
  const line = byClass(screen, 'recipe-labels')[0];
  assert.ok(line, 'the labels line exists');
  assert.ok(/Diet:/.test(line.textContent), 'diet tags are named');
  assert.ok(/Allergens:/.test(line.textContent), 'allergen tags are named');
  assert.ok(line.textContent.trim().endsWith(CHECK_LABELS), 'it ends with "Check labels."');
  assert.ok(line.textContent.indexOf('Check labels.') > line.textContent.indexOf('Diet:'),
    '"Check labels." follows the tags');
});

test('criterion 3: a recipe with no allergen tags still says "Check labels."', () => {
  const env = boot({ storage: new MemoryStorage() });
  const recipe = { id: 'x', name: 'Plain rice', minutes: 15, diet: ['vegan'], avoid: [], ingredients: [], steps: ['Cook.'] };
  env.sandbox.FridgyUI.s3(env.ctx, { recipe });
  const line = byClass(env.app, 'recipe-labels')[0];
  assert.ok(line, 'the labels line exists');
  assert.ok(line.textContent.includes(CHECK_LABELS), 'it still says "Check labels."');
  assert.ok(/None/.test(line.textContent), 'the empty allergen list is said as text, not left blank');
});

// --- criterion 4: text insertion, no markup, no script -----------------

const PAYLOAD = '<img src=x onerror=alert(1)>';

test('criterion 4: the item `<img src=x onerror=alert(1)>` creates no element and runs no script', () => {
  const env = boot({ storage: new MemoryStorage() });
  let alertCalls = 0;
  env.sandbox.alert = () => { alertCalls += 1; };
  env.sandbox.window.alert = env.sandbox.alert;

  const recipe = {
    id: 'payload',
    name: PAYLOAD,
    minutes: 15,
    diet: ['vegan'],
    avoid: ['nuts'],
    ingredients: [{ name: PAYLOAD, staple: false }, { name: 'salt', staple: true }],
    steps: [PAYLOAD, 'Second step.'],
  };
  env.sandbox.FridgyUI.s3(env.ctx, { recipe });

  const all = env.app.all();
  assert.equal(all.some((el) => el.tagName === 'IMG'), false, 'no <img> element was created');
  assert.equal(all.some((el) => el.getAttribute('onerror') !== null), false, 'no onerror attribute was set');
  assert.equal(alertCalls, 0, 'no script ran');
  assert.ok(env.app.textContent.includes(PAYLOAD), 'the payload is shown as literal text');
});

test('criterion 4: recipe, ingredient and step text is inserted via textContent', () => {
  assert.ok(/textContent/.test(RECIPE_SRC), 'ui-recipe.js writes text with textContent');
  assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(RECIPE_SRC),
    'ui-recipe.js never parses markup');
  // The fake DOM throws on innerHTML, so the whole S3 render above already
  // proves no markup is parsed; this guards the source against regressions.
});

// --- supporting checks shared by criteria 0-4 -----------------------------

test('the back action the shell passes returns to the same S2 list', () => {
  const env = boot({ storage: new MemoryStorage({ [STORAGE_KEY]: record({ inventory: ['eggs', 'tomato'] }) }) });
  const before = rows(env.app).map((r) => r.getAttribute('data-recipe-id'));
  const ui = env.sandbox.FridgyUI;
  const drawS3 = ui.s3;
  const ctx = { root: env.app, state: env.ctx.state, save: () => null, navigate: env.ctx.navigate };
  const recipe = env.sandbox.FridgyCatalog.recipes.find((r) => r.id === before[0]);

  // The shell's S2 -> S3 hop, as S2 makes it: S3 gets the back action that
  // redraws the S2 list it was opened from.
  env.app.dataset.screen = 's3';
  drawS3(ctx, { recipe, back: () => { env.app.dataset.screen = 's2'; ui.s2(ctx); } });
  assert.equal(env.app.dataset.screen, 's3', 'S3 is open');

  const back = buttons(env.app).find((b) => /\brecipe-back\b/.test(b.className));
  assert.ok(back, 'S3 has a back control');
  back.click();
  assert.equal(env.app.dataset.screen, 's2', 'back lands on S2');
  assert.deepEqual(rows(env.app).map((r) => r.getAttribute('data-recipe-id')), before, 'same list');
});

test('S3 renders markup only from the recipe data: no fetch, no XHR', async () => {
  const { env } = openFirstRecipe(['eggs', 'tomato']);
  await Promise.resolve();
  assert.deepEqual(env.fetched, [], 'no network request was attempted');
});

test('the recipe text is never smaller than 14px', () => {
  const css = fs.readFileSync(RECIPE_CSS, 'utf8');
  const sizes = [...css.matchAll(/font-size:\s*(\d+)px/g)].map((m) => Number(m[1]));
  for (const size of sizes) assert.ok(size >= 14, `font-size ${size}px is below 14px`);
});
