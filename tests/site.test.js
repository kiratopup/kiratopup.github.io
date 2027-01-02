'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const root = path.resolve(__dirname, '..');

function filesBelow(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? filesBelow(file) : [file];
  });
}

function resolveLocalReference(sourceFile, reference) {
  if (/^(?:[a-z][a-z\d+.-]*:|#)/i.test(reference)) return null;
  const pathname = decodeURIComponent(reference.split(/[?#]/, 1)[0]);
  if (!pathname) return null;
  return pathname.startsWith('/')
    ? path.resolve(root, pathname.slice(1))
    : path.resolve(path.dirname(sourceFile), pathname);
}

test('checked-in HTML, CSS, and manifest assets resolve locally', () => {
  const htmlFiles = [
    'index.html',
    'admin.html',
    '404.html',
    'teste/index.html',
    'teste/admin.html',
    'dev/index.html',
  ].map((file) => path.join(root, file));

  for (const htmlFile of htmlFiles) {
    const html = fs.readFileSync(htmlFile, 'utf8');
    for (const [, reference] of html.matchAll(/(?:src|href)\s*=\s*["']([^"']+)["']/gi)) {
      const target = resolveLocalReference(htmlFile, reference);
      if (target) assert.ok(fs.existsSync(target), `${path.relative(root, htmlFile)} references missing ${reference}`);
    }
  }

  for (const cssFile of filesBelow(root).filter((file) => file.endsWith('.css'))) {
    const css = fs.readFileSync(cssFile, 'utf8');
    for (const [, reference] of css.matchAll(/url\(\s*["']?([^)"']+)["']?\s*\)/gi)) {
      const target = resolveLocalReference(cssFile, reference.trim());
      if (target) assert.ok(fs.existsSync(target), `${path.relative(root, cssFile)} references missing ${reference}`);
    }
  }

  for (const manifestFile of ['manifest.webmanifest', 'teste/manifest.webmanifest']) {
    const file = path.join(root, manifestFile);
    const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const icon of manifest.icons) {
      const target = resolveLocalReference(file, icon.src);
      assert.ok(target && fs.existsSync(target), `${manifestFile} references missing ${icon.src}`);
    }
  }
});

test('local game catalog has unique IDs, valid prices, and existing artwork', () => {
  const context = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'js/games-data.js'), 'utf8'), context);
  const games = context.window.KIRA_GAMES;
  const ids = new Set();

  assert.ok(Array.isArray(games) && games.length > 0, 'game catalog should not be empty');
  for (const game of games) {
    assert.ok(game.id && !ids.has(game.id), `duplicate or empty game ID: ${game.id}`);
    ids.add(game.id);
    assert.ok(Array.isArray(game.packs) && game.packs.length > 0, `${game.id} should define packs`);
    for (const pack of game.packs) {
      assert.ok(Number.isFinite(pack.p) && pack.p > 0, `${game.id} has an invalid price`);
    }
    if (game.img) assert.ok(fs.existsSync(path.join(root, game.img)), `${game.id} artwork is missing: ${game.img}`);
  }
});

test('unverified Megas catalog stays out of customer navigation', () => {
  for (const page of ['index.html', 'teste/index.html']) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    assert.match(html, /data-view="megas"/, `${page} should contain the section`);
    assert.doesNotMatch(html, /data-(?:go|nav)="megas"/, `${page} must not expose unverified packages`);
  }
});

test('customer scripts keep their global dependencies in load order', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script\b[^>]*src=["']([^"']+)["'][^>]*>/gi)].map((match) => match[1]);
  const requiredOrder = [
    'js/games-data.js',
    'js/epay.js',
    'js/app.js',
    'js/megas-dados.js',
    'js/megas.js',
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js',
    'js/supabase-init.js',
  ];
  const positions = requiredOrder.map((name) => scripts.findIndex((src) => src.startsWith(name)));

  assert.ok(positions.every((position) => position >= 0), 'all required scripts should be loaded');
  assert.deepEqual(positions, positions.slice().sort((a, b) => a - b), 'scripts should retain dependency order');
});

test('M-Pesa and e-Mola phone validation accepts only their supported prefixes', () => {
  const context = { window: {}, location: { pathname: '/teste/' } };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'js/epay.js'), 'utf8'), context);
  const pay = context.window.KiraPay;

  assert.equal(pay.numeroOk('mpesa', '841234567'), true);
  assert.equal(pay.numeroOk('mpesa', '+258 851 234 567'), true);
  assert.equal(pay.numeroOk('emola', '861234567'), true);
  assert.equal(pay.numeroOk('emola', '871234567'), true);
  assert.equal(pay.numeroOk('mpesa', '861234567'), false);
  assert.equal(pay.numeroOk('emola', '841234567'), false);
  assert.equal(pay.numeroOk('mpesa', '84123456'), false);
});

test('customer Supabase initialization fails closed when the CDN client is unavailable', () => {
  const context = { window: {}, console: { error() {} } };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'js/supabase-init.js'), 'utf8'), context);
  assert.equal(context.window.db, null);
});

test('admin shows an explicit sign-in error when its Supabase client is unavailable', () => {
  for (const script of ['js/admin.js', 'teste/js/admin.js']) {
    const loginBox = { hidden: true };
    const loginMessage = { textContent: '' };
    const context = {
      window: {},
      document: { getElementById: (id) => id === 'login-box' ? loginBox : loginMessage },
      console: { error() {} },
    };
    vm.runInNewContext(fs.readFileSync(path.join(root, script), 'utf8'), context);
    assert.equal(loginBox.hidden, false, `${script} should show the login panel`);
    assert.match(loginMessage.textContent, /autenticação/, `${script} should explain the failure`);
  }
});
