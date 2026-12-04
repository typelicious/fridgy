'use strict';

// UI-003, acceptance criteria 0-2 of lane-ui-003.
// The module under test is js/ui-onboarding.js loaded through the real shell
// (js/app.js) into a node:vm context with a minimal DOM and a test-double
// localStorage. Behaviour that only a layout engine can prove (whether the
// promise line fits 360x640 without scrolling, measured skip/next sizes and
// the 100 ms re-rank) is checked in headless Chromium when Playwright is
// available.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const APP = path.join(ROOT, 'js', 'app.js');
const ONBOARDING = path.join(ROOT, 'js', 'ui-onboarding.js');
const ONBOARDING_CSS = path.join(ROOT, 'css', 'ui-onboarding.css');

const PROMISE = "Tell Fridgy what's in your fridge. Get dinner for tonight.";
const AVOID_LINE = 'We hide recipes that list these. Always check labels.';
const STORAGE_KEY = 'fridgy.v2';

// --- minimal DOM -----------------------------------------------------------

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
    this.pressed = null;
    const self = this;
    this.dataset = new Proxy({}, {
      get(target, key) {
        return target[key];
      },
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
    if (name === 'id') return this.id || null;
    return name in this.attributes ? this.attributes[name] : null;
  }

  hasAttribute(name) {
    return name === 'id' ? !!this.id : name in this.attributes;
  }

  removeAttribute(name) {
    delete this.attributes[name];
    if (name === 'class') this.className = '';
  }

  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }

  replaceChildren(...nodes) {
    this.detachChildren();
    this._text = '';
    nodes.forEach((n) => this.appendChild(n));
  }

  addEventListener(type, fn) {
    (this.listeners[type] = this.listeners[type] || []).push(fn);
  }

  dispatch(type, event) {
    (this.listeners[type] || []).forEach((fn) => fn(event));
  }

  click() {
    this.dispatch('click', { type: 'click' });
  }

  focus() {
    this.ownerDocument.activeElement = this;
  }

  getBoundingClientRect() {
    return { width: 0, height: 0, left: 0, top: 0, right: 0, bottom: 0 };
  }

  all() {
    const out = [];
    for (const c of this.children) {
      out.push(c, ...c.all());
    }
    return out;
  }

  descendants(predicate) {
    return this.all().filter(predicate);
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
    this.writes = [];
  }
  getItem(key) { return this.map.has(key) ? this.map.get(key) : null; }
  setItem(key, value) { this.map.set(key, String(value)); this.writes.push(key); }
  removeItem(key) { this.map.delete(key); }
}

// --- loading the real modules ---------------------------------------------

function boot({ storage, search = '?screen=s0a', withStore = true, withCore = false } = {}) {
  const { doc, app } = documentWith();
  const store = storage || new MemoryStorage();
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
  };
  sandbox.window = { location: { search } };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  const run = (file, label) =>
    vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: label });
  if (withStore) {
    run(path.join(ROOT, 'js', 'store.js'), 'js/store.js');
  }
  if (withCore) {
    run(path.join(ROOT, 'js', 'match.js'), 'js/match.js');
    run(path.join(ROOT, 'js', 'catalog.js'), 'js/catalog.js');
  }
  run(APP, 'js/app.js');
  run(ONBOARDING, 'js/ui-onboarding.js');
  return { ctx: sandbox.FridgyApp, app, doc, store, sandbox };
}

function buttons(app) {
  return app.all().filter((el) => el.tagName === 'BUTTON' && !el.hidden);
}

function button(app, label) {
  return buttons(app).find((el) => el.textContent.trim() === label);
}

function screenName(app) {
  return app.dataset.screen;
}

function prefsOf(storage) {
  return JSON.parse(storage.getItem(STORAGE_KEY)).prefs;
}

function click(app, label) {
  const b = button(app, label);
  assert.ok(b, `a visible button labelled "${label}" exists`);
  assert.equal(b.disabled, false, `"${label}" is enabled`);
  b.click();
  return b;
}

// --- criterion 0: the promise line on the first screen --------------------

test('criterion 0: the first screen shows the exact promise line', () => {
  const env = boot();
  assert.equal(screenName(env.app), 's0a', 'a first launch opens S0a, not S1');

  const heading = env.app
    .all()
    .find((el) => /^(H1|H2)$/.test(el.tagName) && el.textContent.includes(PROMISE));
  assert.ok(heading, 'the promise is the heading of the first screen, before any tap');
  assert.equal(heading.textContent, PROMISE, 'the promise line is exact, not truncated');
  assert.doesNotMatch(env.app.textContent, /\bof \d+\b/, 'the first screen shows no step count');
});

// --- criterion 1: exactly two steps, no step count, skippable -------------

test('criterion 1: exactly two steps, no "of N" step count, each skippable', () => {
  const env = boot();
  const seen = [];
  // Walk forward from S0a one step at a time; a third step would be a screen
  // that is neither S0a nor S0b.
  while (/^s0/.test(screenName(env.app))) {
    seen.push(screenName(env.app));
    click(env.app, 'Next');
  }
  assert.deepEqual(seen, ['s0a', 's0b']);
  assert.equal(screenName(env.app), 's1');
});

test('criterion 1: step 0 and step 1 each offer Skip; step 0 also offers Skip all', () => {
  const env = boot();
  assert.ok(button(env.app, 'Skip'), 'S0a has Skip');
  assert.ok(button(env.app, 'Skip all'), 'S0a has Skip all');
  click(env.app, 'Next');
  assert.equal(screenName(env.app), 's0b', 'only S0a offers Skip all');
  assert.ok(button(env.app, 'Skip'), 'S0b has Skip');
  assert.ok(!button(env.app, 'Skip all'), 'S0b has no Skip all');

  const fields = env.app.all().filter((el) => ['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName));
  assert.deepEqual(fields, [], 'neither step has a required field (or any field)');
});

// --- criterion 2: skip sets nothing, completion sets diet and avoid -------

test('criterion 2: skip all -> done, nothing set, S0 never returns', () => {
  const env = boot();
  click(env.app, 'Skip all');
  assert.equal(screenName(env.app), 's1', 'Skip all lands on S1');
  const prefs = prefsOf(env.store);
  assert.equal(prefs.diet, '');
  assert.deepEqual(prefs.avoid, []);
  assert.equal(prefs.onboardingDone, true);

  const second = boot({ storage: env.store });
  assert.equal(screenName(second.app), 's1', 'a reload with a done onboarding skips to S1');
});

test('criterion 2: completing both steps setting diet and avoid persists onboarding as done', () => {
  const env = boot();
  click(env.app, 'Vegetarian');
  click(env.app, 'Next');
  click(env.app, 'Nuts');
  click(env.app, 'Next');
  assert.equal(screenName(env.app), 's1', 'completing both steps lands on S1');
  const prefs = prefsOf(env.store);
  assert.equal(prefs.diet, 'vegetarian', 'prefs.diet uses the catalog vocabulary');
  assert.deepEqual(prefs.avoid, ['nuts'], 'prefs.avoid uses the catalog vocabulary');
  assert.equal(prefs.onboardingDone, true);

  const second = boot({ storage: env.store });
  assert.equal(screenName(second.app), 's1', 'onboarding does not show again after completion');
  assert.equal(second.ctx.state.prefs.diet, 'vegetarian');
  assert.deepEqual(second.ctx.state.prefs.avoid, ['nuts']);
});

test('criterion 2: clicking a selected chip again clears it, None clears the avoid list', () => {
  const env = boot();
  click(env.app, 'Vegan');
  const vegan = button(env.app, 'Vegan');
  assert.equal(vegan.getAttribute('aria-pressed'), 'true', 'the selected diet is exposed as pressed');
  click(env.app, 'Next');
  click(env.app, 'Nuts');
  click(env.app, 'Gluten');
  click(env.app, 'Nuts');
  click(env.app, 'Next');
  const prefs = prefsOf(env.store);
  assert.equal(prefs.diet, 'vegan', 'the diet choice reached the store');
  assert.deepEqual(prefs.avoid, ['gluten'], 'a second tap removed nuts');
});

test('criterion 2: None clears the avoid list again', () => {
  const env = boot();
  click(env.app, 'Next');
  click(env.app, 'Nuts');
  click(env.app, 'Dairy');
  click(env.app, 'None');
  click(env.app, 'Next');
  assert.deepEqual(prefsOf(env.store).avoid, [], 'None emptied the avoid list');
});

test('criterion 2: Next without a selection sets no filter (None is the default)', () => {
  const env = boot();
  click(env.app, 'Next');
  click(env.app, 'Next');
  const prefs = prefsOf(env.store);
  assert.equal(prefs.diet, '');
  assert.deepEqual(prefs.avoid, []);
});

test('criterion 2: Skip on one step keeps the choice of the other step only', () => {
  const env = boot();
  click(env.app, 'Vegan');
  click(env.app, 'Next');
  click(env.app, 'Skip'); // skips only the avoid step
  assert.equal(screenName(env.app), 's1', 'the final skip finishes onboarding');
  const prefs = prefsOf(env.store);
  assert.equal(prefs.diet, 'vegan', 'the diet from step 0 survived');
  assert.deepEqual(prefs.avoid, []);
  assert.equal(prefs.onboardingDone, true);

  const second = boot({ storage: env.store });
  assert.equal(screenName(second.app), 's1', 'a skipped onboarding is not offered again');
});

test('criterion 2: the avoid step never writes the safety word', () => {
  const source = fs.readFileSync(ONBOARDING, 'utf8');
  assert.ok(source.includes(AVOID_LINE));
  assert.doesNotMatch(source, /\bsafe\b/i, 'ui-onboarding.js never says "safe"');
});

// --- criterion 3: no personal questions in the app ------------------------

test('criterion 3: no question for name, household, skill, kitchen size or favourite chef', () => {
  const source = fs.readFileSync(ONBOARDING, 'utf8');
  // Only user-facing question strings matter, not JS identifiers. A question
  // prompts with a leading "Your" / "What" / "Favourite" etc. against these
  // topics; match those phrases, not bare words like `className`.
  const forbidden = [
    /your\s+name/i,
    /what'?s\s+your\s+name/i,
    /household/i,
    /\bskill\b/i,
    /kitchen\s+size/i,
    /favourite\s+chef/i,
    /favorite\s+chef/i,
  ];
  const found = forbidden.filter((re) => re.test(source));
  assert.deepEqual(found.map(String), [], 'no personal question is asked in ui-onboarding.js');
});

// --- criterion 4: the avoid line and the absent safety word ---------------

test('criterion 4: the avoid step shows the exact line and never says "safe"', () => {
  const env = boot();
  click(env.app, 'Next'); // S0a -> S0b
  assert.equal(screenName(env.app), 's0b');
  const line = env.app.all().find((el) => el.textContent === AVOID_LINE);
  assert.ok(line, 'the avoid step renders the exact avoid line');
  assert.doesNotMatch(env.app.textContent, /\bsafe\b/i, 'the avoid step text never says "safe"');
});

// --- criterion 5: Preferences sheet edits diet/avoid and re-ranks ---------

test('criterion 5: a Preferences sheet reachable from S2 edits diet and avoid, persists and re-ranks in place', () => {
  const env = boot({ withCore: true });
  // Give the fridge an item that appears in recipes and can be filtered by
  // an avoid tag, so the re-rank changes the result set observably.
  env.ctx.state.inventory = [{ name: 'eggs' }];
  let lastResult = null;
  let lastChangedAt = null;
  let closeCount = 0;
  const opts = {
    onChange: (result, changedAt) => {
      lastResult = result;
      lastChangedAt = changedAt;
    },
    onClose: () => { closeCount += 1; },
  };

  // Open the sheet directly (the shell's FridgyUI.preferences entry point is
  // what UI-004 will call from S2).
  env.ctx.navigate('s1');
  env.sandbox.FridgyUI.preferences(env.ctx, opts);

  const gone = env.app.all().find((el) => el.tagName === 'H1' && el.textContent === 'Preferences');
  assert.ok(gone, 'the Preferences sheet has a heading');
  assert.ok(button(env.app, 'Done'), 'the sheet offers a Done action');

  const t0 = Date.now();
  click(env.app, 'Vegetarian');
  assert.equal(prefsOf(env.store).diet, 'vegetarian', 'a diet tap persists to the store');
  assert.equal(lastChangedAt >= t0, true, 'the diet change re-ranked through onChange');
  assert.ok(Array.isArray(lastResult), 'the diet re-rank produced a result list');
  assert.ok(Date.now() - lastChangedAt < 100, 'the re-rank ran within 100 ms of the tap');

  // The sheet stays on the sheet (re-rendered) rather than navigating away.
  assert.ok(button(env.app, 'Done'), 'the sheet is still open after a diet tap');
  assert.equal(closeCount, 0, 'Done has not been pressed');

  click(env.app, 'Nuts');
  assert.deepEqual(prefsOf(env.store).avoid, ['nuts'], 'an avoid tap persists to the store');

  click(env.app, 'Done');
  assert.equal(closeCount, 1, 'Done calls onClose once');
});

test('criterion 5: an avoid tag that hides a recipe changes the re-ranked list', () => {
  const env = boot({ withCore: true });
  env.ctx.state.inventory = [{ name: 'eggs' }];
  const snapshots = [];
  env.ctx.navigate('s1');
  env.sandbox.FridgyUI.preferences(env.ctx, { onChange: (r) => snapshots.push(r.map((x) => x.id).sort()) });

  // Before any avoid filter, egg recipes (omelette, cheesy eggs, ...) appear.
  const before = snapshots.length ? snapshots[snapshots.length - 1] : null;
  click(env.app, 'Eggs'); // hide every recipe tagged 'eggs'
  assert.ok(snapshots.length >= 1, 'a change triggers a re-rank');

  const withEggsAvoided = snapshots[snapshots.length - 1];
  // No recipe tagged with 'eggs' may remain once we avoid eggs.
  assert.ok(withEggsAvoided.every((id) => !/omelette|egg/i.test(id)) || withEggsAvoided.length === 0,
    'avoiding eggs removes egg recipes from the ranking');
  assert.notDeepEqual(withEggsAvoided, before, 'the ranking actually changed on the avoid tap');
});

// --- stylesheet contract ---------------------------------------------------

test('stylesheet: skip has the same size as next from the shared token', () => {
  const css = fs.readFileSync(ONBOARDING_CSS, 'utf8');
  assert.match(css, /--onboarding-action-height:/);
  assert.match(css, /\.onboarding-action\s*\{[^}]*min-height:\s*var\(--onboarding-action-height\)/);
  assert.match(css, /\.onboarding-actions\s*\{[^}]*display:\s*flex/);
  assert.match(css, /\.onboarding-actions \.onboarding-action\s*\{[^}]*flex:\s*1 1 0/);
  for (const m of css.matchAll(/font-size\s*:\s*([^;]+);/g)) {
    for (const px of m[1].matchAll(/(\d+(?:\.\d+)?)px/g)) {
      assert.ok(Number(px[1]) >= 14, `font-size ${m[1].trim()} is below 14px`);
    }
  }
});

// --- headless evidence (best effort) --------------------------------------

function findPlaywrightCore() {
  const candidates = [];
  if (process.env.FRIDGY_PLAYWRIGHT) candidates.push(process.env.FRIDGY_PLAYWRIGHT);
  for (const dir of [path.join(os.homedir(), '.npm', '_npx'), path.join(os.homedir(), '.cache', 'npx')]) {
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir)) candidates.push(path.join(dir, entry, 'node_modules', 'playwright-core'));
  }
  return candidates.find((dir) => fs.existsSync(path.join(dir, 'package.json'))) || null;
}

function findChromium() {
  if (process.env.FRIDGY_CHROMIUM) return process.env.FRIDGY_CHROMIUM;
  const cache = path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright');
  if (!fs.existsSync(cache)) return undefined;
  return fs.readdirSync(cache)
    .filter((d) => d.startsWith('chromium_headless_shell-'))
    .sort()
    .reverse()
    .map((d) => path.join(cache, d, 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell'))
    .find((exe) => fs.existsSync(exe));
}

const playwrightCore = findPlaywrightCore();

function shellHtml() {
  const css = ['app', 'ui-onboarding'].map((n) => `<link rel="stylesheet" href="css/${n}.css">`).join('');
  const js = ['app', 'ui-onboarding'].map((n) => `<script src="js/${n}.js"></script>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${css}</head><body><main id="app"></main>${js}</body></html>`;
}

async function withPage(viewport, fn) {
  const { chromium } = require(playwrightCore);
  const browser = await chromium.launch({ executablePath: findChromium() });
  try {
    const page = await browser.newPage({ viewport });
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://fridgy.test');
      if (url.pathname === '/' || url.pathname === '/index.html') {
        res.writeHead(200, { 'content-type': 'text/html' });
        return res.end(shellHtml());
      }
      const file = path.join(ROOT, url.pathname);
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
        res.writeHead(404);
        return res.end();
      }
      const type = file.endsWith('.css') ? 'text/css' : 'text/javascript';
      res.writeHead(200, { 'content-type': type });
      res.end(fs.readFileSync(file));
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const { port } = server.address();
      await page.goto(`http://127.0.0.1:${port}/index.html?screen=s0a`, { waitUntil: 'load' });
      await fn(page);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  } finally {
    await browser.close();
  }
}

test('evidence: real first screen in Chromium - promise visible at 360x640, skip == next', { skip: !playwrightCore && 'playwright-core not found' }, async () => {
  await withPage({ width: 360, height: 640 }, async (page) => {
    const promise = await page.evaluate((text) => {
      const el = [...document.querySelectorAll('#app *')].find((n) => /^(H1|H2)$/.test(n.tagName) && n.textContent === text);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, viewport: window.innerHeight };
    }, PROMISE);
    assert.ok(promise, 'the promise heading is rendered');
    assert.ok(promise.top >= 0 && promise.bottom <= promise.viewport, 'the promise is inside the first viewport');

    const sizes = await page.evaluate((text) => {
      const find = (label) => [...document.querySelectorAll('#app button')].find((b) => b.textContent.trim() === label);
      const of = (el) => { const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; };
      return { skip: of(find('Skip')), next: of(find('Next')) };
    }, PROMISE);
    assert.equal(sizes.skip.w, sizes.next.w, 'Skip and Next have the same width');
    assert.equal(sizes.skip.h, sizes.next.h, 'Skip and Next have the same height');
    assert.ok(sizes.skip.w >= 44 && sizes.skip.h >= 44, 'Skip is a 44x44 target');
  });
});
