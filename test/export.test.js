import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { runExport } from '../src/server/exporter.js';
import { extractTracks } from '../src/server/tracks.js';
import { probe } from '../src/server/probe.js';
import { findBinary } from '../src/server/ffmpeg.js';
import { hasFfmpeg, sampleClip } from './helpers.js';

const skip = !hasFfmpeg && 'ffmpeg not installed';
const ctx = () => ({ signal: new AbortController().signal, setProgress() {}, setMessage() {} });
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mlout-'));
process.env.MIXLANE_TMP = path.join(outDir, 'tmp'); // not the cache of the installed app
const noCopy = { copy: async () => {} };

/** mean_volume (dB) of the first audio stream, via volumedetect (prints on stderr). */
function meanVolume(file) {
  const r = spawnSync(findBinary('ffmpeg'), ['-hide_banner', '-nostats', '-i', file, '-vn', '-af', 'volumedetect', '-f', 'null', '-'],
    { encoding: 'utf8', windowsHide: true });
  return Number(/mean_volume: (-?[\d.]+) dB/.exec(r.stderr)[1]);
}

const exportWith = (over) =>
  runExport({ path: sampleClip(), mode: 'size', targetMB: 5, encoder: 'libx264', audioKbps: 128,
    dropMuted: true, volumes: [1, 1, 1], outputPath: path.join(outDir, `${Math.random().toString(36).slice(2)}.mp4`), ...over },
  ctx(), noCopy);

test('export: trim + single mixed audio stream', { skip }, async () => {
  const r = await exportWith({ start: 1, end: 4 });
  const p = await probe(r.output);
  assert.ok(Math.abs(p.duration - 3) < 0.25, `duration ${p.duration}`);
  assert.equal(p.audio.length, 1);
  assert.equal(p.video.codec, 'h264');
  assert.ok(r.bytes < 5 * 1024 * 1024);
  assert.ok(!fs.existsSync(`${r.output}.part.mp4`));
});

test('export: per-track volume is applied (0.5 = -6 dB)', { skip }, async () => {
  const full = await exportWith({ volumes: [1, 0, 0], mode: 'quality' });
  const half = await exportWith({ volumes: [0.5, 0, 0], mode: 'quality' });
  const diff = meanVolume(full.output) - meanVolume(half.output);
  assert.ok(Math.abs(diff - 6.02) < 0.8, `diff ${diff}`);
});

test('export: two uncorrelated tracks are ~3 dB louder than one', { skip }, async () => {
  const one = await exportWith({ volumes: [1, 0, 0], mode: 'quality' });
  const two = await exportWith({ volumes: [1, 1, 0], mode: 'quality' });
  const diff = meanVolume(two.output) - meanVolume(one.output);
  assert.ok(Math.abs(diff - 3.01) < 0.8, `diff ${diff}`);
});

test('export: two-pass lands close to the target size', { skip }, async () => {
  const r = await exportWith({ twoPass: true, targetMB: 3 });
  assert.ok(r.bytes < 3 * 1024 * 1024 * 1.25, `bytes ${r.bytes}`);
  assert.ok(r.bytes > 3 * 1024 * 1024 * 0.4, `bytes ${r.bytes}`);
});

test('export: copy mode leaves the video stream codec alone', { skip }, async () => {
  const r = await exportWith({ mode: 'copy', outputPath: path.join(outDir, 'copy.mkv') });
  assert.equal((await probe(r.output)).video.codec, 'h264');
});

test('export: unknown extension is replaced and reported', { skip }, async () => {
  const r = await exportWith({ outputPath: path.join(outDir, 'x.webm') });
  assert.equal(path.extname(r.output), '.mp4');
  assert.equal(r.notice.extChanged, '.mp4');
});

test('export: refuses to overwrite its own input and reports typed errors', { skip }, async () => {
  const src = sampleClip();
  await assert.rejects(exportWith({ outputPath: src }), { code: 'same-file' });
  await assert.rejects(exportWith({ volumes: [0, 0, 0] }), { code: 'silent' });
  await assert.rejects(exportWith({ start: 5, end: 2 }), { code: 'range' });
  await assert.rejects(exportWith({ targetMB: 0.01 }), { code: 'size' });
  await assert.rejects(exportWith({ outputPath: 'relative.mp4' }), { code: 'bad-output' });
  await assert.rejects(exportWith({ encoder: 'h264_nvenc_nope' }), { code: 'encoder-unavailable' });
});

test('export: clipboard-only uses a temp file and calls copy', { skip }, async () => {
  let copied = null;
  const r = await runExport({ path: sampleClip(), mode: 'quality', volumes: [1, 1, 1], outputPath: null },
    ctx(), { copy: async (f) => { copied = f; } });
  assert.equal(copied, r.output);
  assert.equal(r.clipboard, true);
  assert.equal(r.kept, false);
  fs.rmSync(r.output, { force: true });
});

test('export: clipboard failure is reported, file is kept', { skip }, async () => {
  const r = await exportWith({ copyToClipboard: true }).catch(() => null);
  assert.ok(r);
  const r2 = await runExport({ path: sampleClip(), mode: 'quality', volumes: [1, 1, 1],
    outputPath: path.join(outDir, 'cf.mp4'), copyToClipboard: true }, ctx(), { copy: async () => { throw new Error('nope'); } });
  assert.equal(r2.clipboard, false);
  assert.match(r2.notice.clipboardFailed, /nope/);
  assert.ok(fs.existsSync(r2.output));
});

test('export: cancel stops ffmpeg and leaves no partial file', { skip }, async () => {
  const ac = new AbortController();
  const out = path.join(outDir, 'cancel.mp4');
  const p = runExport({ path: sampleClip(), mode: 'size', targetMB: 20, twoPass: true, volumes: [1, 1, 1], outputPath: out },
    { signal: ac.signal, setProgress() {}, setMessage() { ac.abort(); } }, noCopy);
  await assert.rejects(p);
  assert.ok(!fs.existsSync(out));
  assert.ok(!fs.existsSync(`${out}.part.mp4`));
});

/** A remix of the sample clip: one entry of ffmpeg options per audio track. */
function clipWith(name, tracks) {
  const src = path.join(outDir, name);
  const made = spawnSync(findBinary('ffmpeg'), ['-v', 'error', '-y', '-i', sampleClip(), '-map', '0:v', ...tracks.flatMap((_, i) => ['-map', `0:a:${i}`]),
    '-c:v', 'copy', ...tracks.flatMap((opts, i) => Object.entries(opts).flatMap(([k, v]) => [`-${k}:a:${i}`, v])), src], { windowsHide: true });
  assert.equal(made.status, 0, String(made.stderr));
  return src;
}
const cached = (key, file) => path.join(process.env.MIXLANE_TMP, 'cache', key, file);

test('extractTracks: stereo AAC is copied to one playable file per stream, reused on 2nd call', { skip }, async () => {
  const src = clipWith('stereo.mkv', [{ c: 'aac', ac: '2' }, { c: 'aac', ac: '2' }]);
  const a = await extractTracks(src, 2, ctx());
  assert.deepEqual(a.tracks, [{ index: 0, file: 'a0.m4a' }, { index: 1, file: 'a1.m4a' }]);
  const f = cached(a.key, 'a1.m4a');
  const p = await probe(f);
  assert.equal(p.audio.length, 1);
  assert.equal(p.audio[0].codec, 'aac');
  assert.ok(Math.abs(p.duration - 6) < 0.1);
  const t0 = fs.statSync(f).mtimeMs;
  assert.deepEqual(await extractTracks(src, 2, ctx()), a);
  assert.equal(fs.statSync(f).mtimeMs, t0);
});

test('extractTracks: mono and formats the browser cannot play become opus, next to a copied track', { skip }, async () => {
  const src = clipWith('mixed.mkv', [{ c: 'aac', ac: '2' }, { c: 'ac3', ac: '2' }, { c: 'aac', ac: '1' }]);
  const a = await extractTracks(src, 3, ctx());
  assert.deepEqual(a.tracks.map((t) => t.file), ['a0.m4a', 'a1.webm', 'a2.webm']);
  for (const f of ['a1.webm', 'a2.webm']) assert.equal((await probe(cached(a.key, f))).audio[0].codec, 'opus');
});
