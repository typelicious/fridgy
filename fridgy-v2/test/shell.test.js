'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const CSS_DIR = path.join(ROOT, 'css');
const APP_CSS = path.join(CSS_DIR, 'app.css');
const HARNESS_CSS = path.join(CSS_DIR, 'harness.css');
const SCREEN = path.join(ROOT, 'js', 'screen.js');

// --- criterion 0: design tokens -------------------------------------------

// design-report.md section 2.1 plus the typography, spacing/shape and motion
// tables of 2.2-2.5. Values are the exact v2 values from the report.
const TOKENS = {
  '--color-bg': '#f3fbef',
  '--color-surface': '#ffffff',
  '--color-ink': '#1d2b22',
  '--color-ink-muted': '#5a6b5f',
  '--color-line': '#dcebd5',
  '--color-border-input': '#7d8f82',
  '--color-primary': '#c93a2f',
  '--color-on-primary': '#ffffff',
  '--color-accent': '#6c4cff',
  '--color-success-text': '#1a6b4d',
  '--color-success-bg': '#e3f6ec',
  '--color-warn-text': '#7a5600',
  '--color-warn-bg': '#fff1c9',
  '--color-danger-text': '#b3261e',
  '--color-danger-bg': '#ffe9e6',
  '--color-missing-text': '#8a2d10',
  '--color-missing-bg': '#fde8e1',
  '--color-focus': '#6c4cff',
  '--font-family': 'ui-rounded,"SF Pro Rounded","Avenir Next Rounded","Nunito","Segoe UI",system-ui,sans-serif',
  '--font-size-base': '16px',
  '--font-size-small': '14px',
  '--font-size-h1': '28px',
  '--font-weight-h1': '800',
  '--font-size-h2': '22px',
  '--font-weight-h2': '800',
  '--font-size-h3': '18px',
  '--font-weight-h3': '700',
  '--line-height-body': '1.4',
  '--line-height-heading': '1.2',
  '--letter-spacing-heading': '-.01em',
  '--space-1': '4px',
  '--space-2': '8px',
  '--space-3': '12px',
  '--space-4': '16px',
  '--space-5': '24px',
  '--space-6': '32px',
  '--radius-card': '16px',
  '--radius-control': '12px',
  '--radius-pill': '999px',
  '--layout-max-width': '560px',
  '--size-touch-min': '44px',
  '--border-width-input': '2px',
  '--border-width-card': '1px',
  '--shadow-card': '0 1px 2px rgba(29,43,34,.12)',
  '--motion-feedback': '100ms',
  '--motion-transition': '150ms ease-out',
};

function readAppCss() {
  return fs.readFileSync(APP_CSS, 'utf8');
}

function readDeclarations(css) {
  const decls = new Map();
  for (const m of css.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    const name = m[1];
    const value = m[2].trim();
    assert.ok(!decls.has(name), `token ${name} declared more than once`);
    decls.set(name, value);
  }
  return decls;
}

test('criterion 0: app.css declares every design token with its exact v2 value', () => {
  const decls = readDeclarations(readAppCss());
  for (const [name, value] of Object.entries(TOKENS)) {
    assert.ok(decls.has(name), `missing custom property ${name}`);
    assert.equal(decls.get(name), value, `wrong value for ${name}`);
  }
});

test('criterion 0: no text size below 14px anywhere in the v2 stylesheets', () => {
  for (const file of fs.readdirSync(CSS_DIR).filter((f) => f.endsWith('.css'))) {
    const css = fs.readFileSync(path.join(CSS_DIR, file), 'utf8');
    for (const m of css.matchAll(/font-size\s*:\s*([^;]+);/g)) {
      for (const px of m[1].matchAll(/(\d+(?:\.\d+)?)px/g)) {
        assert.ok(Number(px[1]) >= 14, `${file}: font-size ${m[1].trim()} is below 14px`);
      }
    }
  }
});

test('criterion 0: v1 radial-gradient background and emoji hero are absent', () => {
  for (const file of fs.readdirSync(CSS_DIR).filter((f) => f.endsWith('.css'))) {
    const css = fs.readFileSync(path.join(CSS_DIR, file), 'utf8');
    assert.doesNotMatch(css, /radial-gradient/i, `${file} uses a radial-gradient`);
  }
  for (const file of ['js/app.js', 'js/screen.js']) {
    const js = fs.readFileSync(path.join(ROOT, file), 'utf8');
    assert.doesNotMatch(js, /\p{Extended_Pictographic}/u, `${file} contains an emoji`);
  }
});

// --- criteria 1 and 2: headless viewport checks ----------------------------

function findPlaywrightCore() {
  const candidates = [];
  if (process.env.FRIDGY_PLAYWRIGHT) candidates.push(process.env.FRIDGY_PLAYWRIGHT);
  for (const dir of [path.join(os.homedir(), '.npm', '_npx'), path.join(os.homedir(), '.cache', 'npx')]) {
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir)) candidates.push(path.join(dir, entry, 'node_modules', 'playwright-core'));
  }
  return candidates.find((dir) => fs.existsSync(path.join(dir, 'package.json'))) || null;
}

const playwrightCore = findPlaywrightCore();

const AT_320 = `(() => {
  const W = innerWidth;
  const over = [...document.querySelectorAll('body *')]
    .filter((el) => {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.position === 'fixed') return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.right > W + 0.5;
    })
    .map((el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + ':' + Math.round(el.getBoundingClientRect().right));
  const wideBox = [...document.querySelectorAll('body *')]
    .filter((el) => { const s = getComputedStyle(el); return s.display !== 'inline' && el.getBoundingClientRect().width > 560.5; })
    .map((el) => el.tagName.toLowerCase());
  return {
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
    overflowing: over,
    wideBox,
    contentWidth: document.getElementById('app').getBoundingClientRect().width,
  };
})()`;

const TARGETS = `(() => {
  const focusable = 'a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"]), [role="button"]';
  return [...document.querySelectorAll('#app ' + focusable)]
    .filter((el) => {
      const s = getComputedStyle(el);
      return s.display !== 'none' && s.visibility !== 'hidden' && el.getBoundingClientRect().width > 0;
    })
    .map((el) => {
      const r = el.getBoundingClientRect();
      return {
        el: el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className ? '.' + String(el.className).split(' ')[0] : ''),
        w: Math.round(r.width * 100) / 100,
        h: Math.round(r.height * 100) / 100,
      };
    });
})()`;

// Every screen is rendered inside the same frame the shell uses (see
// js/screen.js). harness.css is an empty <style> element loaded after all
// core stylesheets, so the browser can prove that no core rule depends on
// cascade order.
const CORE_CSS = ['app', 'ui-fridge', 'ui-onboarding', 'ui-results', 'ui-recipe'];

// Playwright only launches the Chromium revision it was built for. The
// checks do not depend on that exact build, so any installed headless shell
// works: FRIDGY_CHROMIUM, else the newest playwright cache entry, else the
// Playwright default.
function findChromium() {
  if (process.env.FRIDGY_CHROMIUM) return process.env.FRIDGY_CHROMIUM;
  const cache = path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright');
  if (!fs.existsSync(cache)) return undefined;
  const shells = fs.readdirSync(cache)
    .filter((d) => d.startsWith('chromium_headless_shell-'))
    .sort()
    .reverse()
    .map((d) => path.join(cache, d, 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell'));
  return shells.find((exe) => fs.existsSync(exe));
}

async function withPage(fn) {
  assert.ok(playwrightCore, 'playwright-core not found (set FRIDGY_PLAYWRIGHT)');
  const { chromium } = require(playwrightCore);
  const browser = await chromium.launch({ executablePath: findChromium() });
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 640 } });
    const errors = [];
    const missing = [];
    page.on('pageerror', (err) => errors.push(String(err)));
    page.on('requestfailed', (req) => missing.push(req.url()));
    page.on('response', (res) => { if (res.status() === 404) missing.push(`${res.status()} ${res.url()}`); });
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      const file = path.join(ROOT, url.pathname);
      if (url.pathname === '/render.html') {
        return route.fulfill({ status: 200, contentType: 'text/html', body: renderHtml() });
      }
      if (url.pathname === '/js/screen.js') {
        return route.fulfill({ status: 200, contentType: 'text/javascript', body: screenHarness() });
      }
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
        return route.fulfill({ status: 404, body: '' });
      }
      return route.fulfill({ status: 200, path: file });
    });
    await page.goto('http://fridgy.test/render.html', { waitUntil: 'load' });
    await page.waitForFunction('document.documentElement.dataset.fridgyShell === "ready"', null, { timeout: 15000 });
    await fn(page, errors, missing);
  } finally {
    await browser.close();
  }
}

function renderHtml() {
  const css = [...CORE_CSS.map((n) => `css/${n}.css`), 'css/harness.css']
    .map((href) => `<link rel="stylesheet" href="${href}">`).join('\n');
  return `<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${css}</head>
<body><div id="mount"><main id="app"></main></div><script src="js/screen.js"></script></body></html>`;
}

// Loads every core stylesheet, then constructs the shell one screen after
// another with component markup that uses the design tokens and classes.
function screenHarness() {
  const source = fs.readFileSync(SCREEN, 'utf8');
  return `${source}
  window.FridgyScreen.runPage(localStorage.getItem('fridgy.screen') || 's1');`;
}

test('criterion 1: content is at most 560px wide', async () => {
  await withPage(async (page) => {
    const at320 = await page.evaluate(AT_320);
    assert.deepEqual(at320.wideBox, [], 'boxes wider than 560px');
    await page.setViewportSize({ width: 1280, height: 800 });
    const at1280 = await page.evaluate("document.getElementById('app').getBoundingClientRect().width");
    assert.ok(at1280 <= 560, `content is ${at1280}px wide on a 1280px viewport`);
  });
});

test('criterion 1: every screen has no horizontal scroll at 320px', async () => {
  await withPage(async (page) => {
    for (const name of ['s0a', 's0b', 's1', 's2', 's3']) {
      await page.evaluate((n) => { localStorage.setItem('fridgy.screen', n); }, name);
      await page.reload({ waitUntil: 'load' });
      await page.waitForFunction('document.documentElement.dataset.fridgyShell === "ready"');
      const r = await page.evaluate(AT_320);
      assert.equal(r.scrollWidth, r.clientWidth, `${name}: document scrolls horizontally`);
      assert.equal(r.bodyScrollWidth, r.clientWidth, `${name}: body scrolls horizontally`);
      assert.deepEqual(r.overflowing, [], `${name}: elements extend past the viewport`);
      assert.ok(r.contentWidth <= 560, `${name}: content is ${r.contentWidth}px wide`);
    }
  });
});

test('criterion 2: every interactive element is at least 44x44 CSS px', async () => {
  await withPage(async (page) => {
    for (const name of ['s0a', 's0b', 's1', 's2', 's3']) {
      await page.evaluate((n) => { localStorage.setItem('fridgy.screen', n); }, name);
      await page.reload({ waitUntil: 'load' });
      await page.waitForFunction('document.documentElement.dataset.fridgyShell === "ready"');
      const targets = await page.evaluate(TARGETS);
      assert.ok(targets.length >= 1, `${name}: expected controls, found ${targets.length}`);
      for (const t of targets) {
        assert.ok(t.w >= 44, `${name}: ${t.el} is ${t.w}px wide`);
        assert.ok(t.h >= 44, `${name}: ${t.el} is ${t.h}px high`);
      }
    }
  });
});

test('screen harness runs without page errors or missing resources', async () => {
  await withPage(async (page, errors, missing) => {
    assert.deepEqual(missing, []);
    assert.deepEqual(errors, []);
  });
});

test('harness.css is an empty style frame loaded after every core sheet', () => {
  assert.equal(fs.readFileSync(HARNESS_CSS, 'utf8').trim(), '<style></style>');
  const html = renderHtml();
  const recipe = html.indexOf('href="css/ui-recipe.css"');
  const harness = html.indexOf('href="css/harness.css"');
  assert.ok(recipe !== -1 && harness > recipe, 'harness.css must be linked after ui-recipe.css');
  assert.ok(html.indexOf('</head>') > harness, 'harness.css must be in <head>');
});
