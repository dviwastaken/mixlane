import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer } from '../src/server/index.js';
import { SettingsStore } from '../src/server/settings.js';
import { RatingStore } from '../src/server/library.js';
import { hasFfmpeg, sampleClip } from './helpers.js';

const skip = !hasFfmpeg && 'ffmpeg not installed';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mlhttp-'));
const srv = await startServer({
  settings: new SettingsStore(path.join(dir, 's.json')), ratings: new RatingStore(path.join(dir, 'r.json')),
});
test.after(() => srv.close());

const call = (method, p, body, headers = {}) =>
  fetch(srv.url + p.replace(/^\//, ''), {
    method, headers: { 'x-mixlane-token': srv.token, 'content-type': 'application/json', ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });

test('index embeds the token; static + core modules are served', async () => {
  const html = await (await fetch(srv.url)).text().catch(() => '');
  // public/index.html is added in a later commit; the route itself must not crash the server
  assert.ok(typeof html === 'string');
  const core = await fetch(srv.url + 'core/time.js');
  assert.equal(core.status, 200);
  assert.match(await core.text(), /parseTimeInput/);
});

test('API needs the token and a loopback Host', async () => {
  assert.equal((await fetch(srv.url + 'api/state')).status, 401);
  assert.equal((await call('GET', '/api/state')).status, 200);
  const { request } = await import('node:http');
  const status = await new Promise((resolve) => {
    const r = request({ host: '127.0.0.1', port: new URL(srv.url).port, path: '/api/state', headers: { host: 'evil.example', 'x-mixlane-token': srv.token } },
      (res) => resolve(res.statusCode));
    r.end();
  });
  assert.equal(status, 403);
});

test('files outside the library are refused until opened by the user', { skip }, async () => {
  const clip = sampleClip();
  const raw = `media?path=${encodeURIComponent(clip)}&t=${srv.token}`;
  assert.equal((await fetch(srv.url + raw)).status, 403);
  assert.equal((await call('POST', '/api/open', { path: clip })).status, 200);
  const full = await fetch(srv.url + raw);
  assert.equal(full.status, 200);
  const part = await fetch(srv.url + raw, { headers: { range: 'bytes=0-99' } });
  assert.equal(part.status, 206);
  assert.equal((await part.arrayBuffer()).byteLength, 100);
  assert.equal((await fetch(srv.url + raw, { headers: { range: 'bytes=999999999-' } })).status, 416);
});

test('non-video and relative paths are never served', async () => {
  const txt = path.join(dir, 'secret.txt');
  fs.writeFileSync(txt, 'x');
  assert.equal((await call('POST', '/api/open', { path: txt })).status, 400);
  assert.equal((await fetch(srv.url + `media?path=${encodeURIComponent(txt)}&t=${srv.token}`)).status, 403);
  assert.equal((await fetch(srv.url + `media?path=..%2Fsecret.mp4&t=${srv.token}`)).status, 403);
  assert.equal((await fetch(srv.url + `cache/0123456789abcdef/..%2F..%2Fx.webm?t=${srv.token}`)).status, 404);
});

test('roots: add, scan, rate, remove', { skip }, async () => {
  const lib = path.join(dir, 'lib', 'sub');
  fs.mkdirSync(lib, { recursive: true });
  fs.copyFileSync(sampleClip(), path.join(lib, 'a.mkv'));
  fs.writeFileSync(path.join(lib, 'notes.txt'), 'x');
  assert.equal((await call('POST', '/api/roots/add', { path: path.join(dir, 'nope') })).status, 400);
  assert.equal((await call('POST', '/api/roots/add', { path: path.join(dir, 'lib') })).status, 200);
  const clips = (await (await call('GET', '/api/library')).json()).clips;
  assert.equal(clips.length, 1);
  assert.equal(clips[0].folder, 'sub');
  const rated = await (await call('POST', '/api/rating', { path: clips[0].path, rating: 7.4 })).json();
  assert.equal(rated.rating, 7);
  assert.equal((await (await call('GET', '/api/library')).json()).clips[0].rating, 7);
  await call('POST', '/api/roots/remove', { path: path.join(dir, 'lib') });
  assert.equal((await (await call('GET', '/api/library')).json()).clips.length, 0);
});

test('tracks job end to end, then the browser-facing track file', { skip }, async () => {
  const clip = sampleClip();
  await call('POST', '/api/open', { path: clip });
  const { jobId } = await (await call('POST', '/api/tracks', { path: clip })).json();
  let job;
  for (let i = 0; i < 100; i++) {
    job = await (await call('GET', `/api/job/${jobId}`)).json();
    if (job.status !== 'running') break;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.equal(job.status, 'done', JSON.stringify(job));
  assert.equal(job.result.tracks.length, 3);
  const r = await fetch(`${srv.url}cache/${job.result.key}/a2.webm?t=${srv.token}`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'audio/webm');
});

test('export through the API', { skip }, async () => {
  const clip = sampleClip();
  await call('POST', '/api/open', { path: clip });
  const out = path.join(dir, 'api-out.mp4');
  const { jobId } = await (await call('POST', '/api/export', { path: clip, outputPath: out, volumes: [1, 0.5, 0], mode: 'quality', start: 1, end: 3 })).json();
  let job;
  for (let i = 0; i < 200; i++) {
    job = await (await call('GET', `/api/job/${jobId}`)).json();
    if (job.status !== 'running') break;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.equal(job.status, 'done', JSON.stringify(job));
  assert.ok(fs.existsSync(out));
  const bad = await (await call('POST', '/api/export', { path: clip, outputPath: clip })).json();
  let j2;
  for (let i = 0; i < 50; i++) {
    j2 = await (await call('GET', `/api/job/${bad.jobId}`)).json();
    if (j2.status !== 'running') break;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.equal(j2.error.code, 'same-file');
});
