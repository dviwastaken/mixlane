import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { compareVersions, pickUpdate } from '../src/core/update.js';
import { createUpdater } from '../src/server/updater.js';
import { startServer } from '../src/server/index.js';

const rel = (tag, extra = {}) => ({
  tag_name: tag, draft: false, prerelease: false,
  assets: [{ name: `Mixlane-Setup-${tag.replace(/^v/, '')}.exe`, size: 5, state: 'uploaded' }], ...extra,
});

test('versions compare numerically, with or without the v', () => {
  assert.equal(compareVersions('1.10.0', '1.9.0'), 1);
  assert.equal(compareVersions('v1.1.0', '1.1.0'), 0);
  assert.equal(compareVersions('1.0.9', '1.1'), -1);
});

test('only a newer, published release with its installer counts', () => {
  assert.deepEqual(pickUpdate(rel('v1.2.0'), '1.1.0'), { version: '1.2.0', tag: 'v1.2.0', name: 'Mixlane-Setup-1.2.0.exe', size: 5 });
  assert.equal(pickUpdate(rel('v1.1.0'), '1.1.0'), null);
  assert.equal(pickUpdate(rel('v1.0.0'), '1.1.0'), null);
  assert.equal(pickUpdate(rel('v1.2.0', { draft: true }), '1.1.0'), null);
  assert.equal(pickUpdate(rel('v1.2.0', { prerelease: true }), '1.1.0'), null);
  assert.equal(pickUpdate(rel('v1.2.0', { assets: [] }), '1.1.0'), null);
  assert.equal(pickUpdate(rel('v1.2.0', { assets: [{ name: 'Mixlane-Setup-1.3.0.exe', size: 5 }] }), '1.1.0'), null);
  assert.equal(pickUpdate(rel('nightly'), '1.1.0'), null);
});

/** A fake `gh`: answers the release lookup and "downloads" `bytes` bytes. */
function fakeGh(release, { bytes = 5, calls = [] } = {}) {
  const gh = async (args) => {
    calls.push(args);
    if (args[0] === 'api') return JSON.stringify(release);
    fs.writeFileSync(path.join(args[args.indexOf('-D') + 1], args[args.indexOf('-p') + 1]), Buffer.alloc(bytes));
    return '';
  };
  return Object.assign(gh, { calls });
}
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'mlup-'));

test('a newer release is downloaded and becomes ready; asking again does not download twice', async () => {
  const dir = tmp();
  const gh = fakeGh(rel('v1.2.0'));
  const u = createUpdater({ current: '1.1.0', dir, gh });
  assert.deepEqual({ ...await u.check() }, { status: 'ready', version: '1.2.0' });
  assert.equal(fs.statSync(path.join(dir, 'Mixlane-Setup-1.2.0.exe')).size, 5);
  assert.equal(gh.calls.filter((c) => c[0] === 'release').length, 1);
  await u.check();
  assert.equal(gh.calls.filter((c) => c[0] === 'release').length, 1);
});

test('an older installer left behind is removed', async () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'Mixlane-Setup-1.1.5.exe'), 'x');
  await createUpdater({ current: '1.1.0', dir, gh: fakeGh(rel('v1.2.0')) }).check();
  assert.deepEqual(fs.readdirSync(dir), ['Mixlane-Setup-1.2.0.exe']);
});

test('the same version is current, nothing is downloaded', async () => {
  const gh = fakeGh(rel('v1.1.0'));
  const u = createUpdater({ current: '1.1.0', dir: tmp(), gh });
  assert.equal((await u.check()).status, 'current');
  assert.equal(gh.calls.length, 1);
});

test('a short download is discarded and reported', async () => {
  const dir = tmp();
  const u = createUpdater({ current: '1.1.0', dir, gh: fakeGh(rel('v1.2.0'), { bytes: 2 }) });
  const s = await u.check();
  assert.equal(s.status, 'error');
  assert.deepEqual(fs.readdirSync(dir), []);
  assert.throws(() => u.install(), /no-update/);
});

test('without gh the check fails quietly', async () => {
  const gh = async () => { throw Object.assign(new Error('spawn gh ENOENT'), { code: 'ENOENT' }); };
  const s = await createUpdater({ current: '1.1.0', dir: tmp(), gh }).check();
  assert.equal(s.status, 'error');
  assert.equal(s.reason, 'no-gh');
});

test('install hands the downloaded file to a detached script and quits', async () => {
  const dir = tmp();
  const run = [];
  let quit = 0;
  const u = createUpdater({
    current: '1.1.0', dir, gh: fakeGh(rel('v1.2.0')), detached: (script, env) => run.push({ script, env }), onInstall: () => quit++,
    exe: 'C:\\Mixlane\\Mixlane.exe', pid: 4242,
  });
  assert.throws(() => u.install(), /no-update/); // nothing downloaded yet
  await u.check();
  u.install();
  assert.equal(quit, 1);
  assert.equal(run.length, 1);
  assert.deepEqual(run[0].env, { ML_PID: '4242', ML_SETUP: path.join(dir, 'Mixlane-Setup-1.2.0.exe'), ML_EXE: 'C:\\Mixlane\\Mixlane.exe' });
  assert.match(run[0].script, /Wait-Process[\s\S]*ML_SETUP[\s\S]*'\/S'[\s\S]*ML_EXE/);
});

test('the server exposes the update state and the install call only when updates are on', async () => {
  const off = await startServer({ port: 0, token: 't', uiDir: tmp() });
  const get = (s, p, method = 'GET') => fetch(`${s.url}api/${p}`, { method, headers: { 'x-mixlane-token': 't' }, ...(method === 'POST' ? { body: '{}' } : {}) });
  try {
    assert.deepEqual(await (await get(off, 'update')).json(), { status: 'off' });
    assert.equal((await get(off, 'update/install', 'POST')).status, 404);
  } finally {
    await off.close();
  }

  const dir = tmp();
  let quit = 0;
  const on = await startServer({
    port: 0, token: 't', uiDir: tmp(),
    updates: { dir, gh: fakeGh(rel('v9.0.0')), detached: () => {}, onInstall: () => quit++, timing: { delay: 500, period: 3_600_000 } },
  });
  try {
    assert.equal((await get(on, 'update/install', 'POST')).status, 409); // not downloaded yet
    for (let i = 0; i < 100 && (await (await get(on, 'update')).json()).status !== 'ready'; i++) await new Promise((r) => setTimeout(r, 50));
    assert.deepEqual(await (await get(on, 'update')).json(), { status: 'ready', version: '9.0.0' });
    assert.equal((await get(on, 'update/install', 'POST')).status, 200);
    assert.equal(quit, 1);
  } finally {
    await on.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
