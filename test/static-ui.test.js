import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../src/server/index.js';
import { SettingsStore } from '../src/server/settings.js';
import { RatingStore } from '../src/server/library.js';

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web', 'dist');
const skip = !fs.existsSync(path.join(dist, 'index.html')) && 'web/dist not built (npm run build)';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mlui-'));
const srv = await startServer({
  token: 'fixed-test-token',
  settings: new SettingsStore(path.join(dir, 's.json')), ratings: new RatingStore(path.join(dir, 'r.json')),
});
test.after(() => srv.close());

test('a fixed token is used and swapped into the built index', { skip }, async () => {
  assert.equal(srv.token, 'fixed-test-token');
  const html = await (await fetch(srv.url)).text();
  assert.match(html, /name="mixlane-token" content="fixed-test-token"/);
  assert.ok(!html.includes('__TOKEN__'));
});

test('built assets are served from sub folders with the right type', { skip }, async () => {
  const html = await (await fetch(srv.url)).text();
  const js = /src="(\/assets\/[^"]+\.js)"/.exec(html)?.[1];
  assert.ok(js, 'index references a bundled script');
  const res = await fetch(srv.url + js.slice(1));
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /javascript/);
});

test('static serving never leaves the UI folder', { skip }, async () => {
  for (const p of ['..%2f..%2fpackage.json', '..%5c..%5cpackage.json', 'assets%2f..%2f..%2f..%2fpackage.json']) {
    const res = await fetch(srv.url + p);
    assert.notEqual(res.status, 200, p);
  }
});
