import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer } from '../src/server/index.js';
import { SettingsStore } from '../src/server/settings.js';
import { RatingStore } from '../src/server/library.js';

// A tiny stand-in for web/dist, so these tests need no build.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mlui-'));
const ui = path.join(dir, 'dist');
fs.mkdirSync(path.join(ui, 'assets'), { recursive: true });
fs.writeFileSync(path.join(ui, 'index.html'), '<!doctype html><meta name="mixlane-token" content="__TOKEN__"><script type="module" src="/assets/app.js"></script>');
fs.writeFileSync(path.join(ui, 'assets', 'app.js'), 'console.log(1)');
fs.writeFileSync(path.join(ui, 'assets', 'font.woff2'), 'x');
fs.writeFileSync(path.join(dir, 'secret.json'), '{"secret":true}');

const stores = { settings: new SettingsStore(path.join(dir, 's.json')), ratings: new RatingStore(path.join(dir, 'r.json')) };
const srv = await startServer({ token: 'fixed-test-token', uiDir: ui, ...stores });
const bare = await startServer({ uiDir: path.join(dir, 'missing'), ...stores });
test.after(() => Promise.all([srv.close(), bare.close()]));

test('a fixed token is used and swapped into the built index', async () => {
  assert.equal(srv.token, 'fixed-test-token');
  const res = await fetch(srv.url);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /html/);
  const html = await res.text();
  assert.match(html, /name="mixlane-token" content="fixed-test-token"/);
  assert.ok(!html.includes('__TOKEN__'));
});

test('built assets are served from sub folders with the right type', async () => {
  const js = await fetch(srv.url + 'assets/app.js');
  assert.equal(js.status, 200);
  assert.match(js.headers.get('content-type'), /javascript/);
  const font = await fetch(srv.url + 'assets/font.woff2');
  assert.equal(font.headers.get('content-type'), 'font/woff2');
  assert.equal((await fetch(srv.url + 'assets/missing.js')).status, 404);
});

test('static serving never leaves the UI folder', async () => {
  for (const p of ['..%2fsecret.json', '..%5csecret.json', 'assets%2f..%2f..%2fsecret.json', '..%2f..%2fpackage.json']) {
    const res = await fetch(srv.url + p);
    assert.notEqual(res.status, 200, p);
    assert.ok(!(await res.text()).includes('secret'), p);
  }
});

test('the shared core is no longer served over HTTP (the interface bundles it)', async () => {
  assert.equal((await fetch(srv.url + 'core/time.js')).status, 404);
});

test('with no build the page says what to run, and the API still works', async () => {
  const res = await fetch(bare.url);
  assert.equal(res.status, 503);
  assert.match(await res.text(), /npm run build/);
  const api = await fetch(bare.url + 'api/state', { headers: { 'x-mixlane-token': bare.token } });
  assert.equal(api.status, 200);
});
