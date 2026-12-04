'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const INDEX = path.join(__dirname, '..', 'index.html');

function readIndex() {
  return fs.readFileSync(INDEX, 'utf8');
}

function extractBlock(html, name) {
  const start = `/* ${name}:start */`;
  const end = `/* ${name}:end */`;
  const from = html.indexOf(start);
  const to = html.indexOf(end);
  assert.ok(from !== -1, `missing marker ${start}`);
  assert.ok(to !== -1, `missing marker ${end}`);
  assert.ok(to > from, `${end} must follow ${start}`);
  assert.equal(html.indexOf(start, from + 1), -1, `duplicate marker ${start}`);
  assert.equal(html.indexOf(end, to + 1), -1, `duplicate marker ${end}`);
  return html.slice(from + start.length, to);
}

test('index.html declares lang, viewport and a CSP with connect-src none', () => {
  const html = readIndex();
  assert.match(html, /<html[^>]*\slang="en"[^>]*>/);
  assert.match(html, /<meta\s+name="viewport"\s+content="[^"]*width=device-width[^"]*"\s*\/?>/);
  const csp = html.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]*)"\s*\/?>/);
  assert.ok(csp, 'missing CSP meta tag');
  assert.match(csp[1], /(^|;)\s*connect-src 'none'\s*(;|$)/);
});

test('index.html contains the core and data marker pairs', () => {
  const html = readIndex();
  extractBlock(html, 'core');
  extractBlock(html, 'data');
});

test('core block loads in an isolated context without DOM or storage', () => {
  const code = extractBlock(readIndex(), 'core');
  const sandbox = vm.createContext({});
  vm.runInContext(code, sandbox, { filename: 'index.html#core' });
  assert.equal(typeof sandbox.FridgyCore, 'object');
  assert.equal(sandbox.FridgyCore.schemaVersion, 1);
});

test('data block loads in an isolated context without DOM or storage', () => {
  const code = extractBlock(readIndex(), 'data');
  const sandbox = vm.createContext({});
  vm.runInContext(code, sandbox, { filename: 'index.html#data' });
  assert.equal(typeof sandbox.FridgyData, 'object');
  assert.equal(sandbox.FridgyData.storageKey, 'fridgy.v2');
});
