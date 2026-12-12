import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pub = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const read = (f) => fs.readFileSync(path.join(pub, f), 'utf8');

test('every data-i18n / data-tip key used in HTML exists in both languages', async () => {
  const html = read('index.html');
  const keys = [...html.matchAll(/data-(?:i18n|tip|ph)="(\w+)"/g)].map((m) => m[1]);
  const { dicts } = await import('../public/i18n.js');
  for (const k of new Set(keys)) {
    assert.ok(k in dicts.en && k in dicts.tr, `i18n key "${k}" must exist in en and tr`);
  }
});

test('en and tr define the same keys', async () => {
  const { dicts } = await import('../public/i18n.js');
  const en = Object.keys(dicts.en), tr = Object.keys(dicts.tr);
  assert.deepEqual(en.filter((k) => !(k in dicts.tr)), []);
  assert.deepEqual(tr.filter((k) => !(k in dicts.en)), []);
});

test('icons used in the page are defined', () => {
  const html = read('index.html');
  const defined = new Set([...html.matchAll(/id="i-([\w-]+)"/g)].map((m) => m[1]));
  const used = new Set();
  for (const f of ['index.html', 'app.js', 'dialogs.js']) {
    for (const m of read(f).matchAll(/#i-([\w-]+)/g)) used.add(m[1]);
  }
  for (const m of read('app.js').matchAll(/icon\('([\w-]+)'\)/g)) used.add(m[1]);
  for (const u of used) assert.ok(defined.has(u), `missing icon ${u}`);
});

test('ids referenced from app.js exist in index.html', () => {
  const html = read('index.html');
  const ids = new Set([...html.matchAll(/id="([\w-]+)"/g)].map((m) => m[1]));
  for (const m of read('app.js').matchAll(/\$\('(\w+)'\)/g)) assert.ok(ids.has(m[1]), `app.js uses missing #${m[1]}`);
});
