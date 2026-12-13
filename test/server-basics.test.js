import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SettingsStore, sanitize } from '../src/server/settings.js';
import { Jobs, JobError } from '../src/server/jobs.js';
import { normalizeProbe, probe } from '../src/server/probe.js';
import { ffmpegInfo } from '../src/server/ffmpeg.js';
import { hasFfmpeg, sampleClip } from './helpers.js';

test('sanitize clamps and fills defaults', () => {
  const s = sanitize({ language: 'xx', steps: { volume: 999 }, export: { targetMB: -4, mode: 'bogus', twoPass: 1 } });
  assert.equal(s.language, 'auto');
  assert.equal(s.steps.volume, 25);
  assert.equal(s.export.targetMB, 1);
  assert.equal(s.export.mode, 'size');
  assert.equal(s.export.twoPass, true);
  assert.equal(s.bindings.playPause, 'Space');
});

test('settings persist atomically and recents are bounded', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mlset-')), 's.json');
  const st = new SettingsStore(file);
  st.update({ language: 'tr', roots: ['C:\\clips', 'C:\\clips'] });
  for (let i = 0; i < 40; i++) st.pushRecent(`c:\\v${i}.mp4`);
  const again = new SettingsStore(file).get();
  assert.equal(again.language, 'tr');
  assert.deepEqual(again.roots, ['C:\\clips']);
  assert.equal(again.recent.length, 30);
  assert.equal(again.recent[0], 'c:\\v39.mp4');
});

test('corrupt settings file falls back to defaults', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mlset-')), 's.json');
  fs.writeFileSync(file, '{not json');
  assert.equal(new SettingsStore(file).get().autoplay, 'off');
});

test('jobs: done, error, cancel, dedupe by key', async () => {
  const jobs = new Jobs();
  const ok = jobs.start('t', async (c) => { c.setProgress(0.5); return 7; });
  const bad = jobs.start('t', async () => { throw new JobError('boom', 'detail'); });
  const slow = jobs.start('t', (c) => new Promise((res, rej) => c.signal.addEventListener('abort', () => rej(new Error('x')))), { key: 'k' });
  assert.equal(jobs.start('t', async () => 1, { key: 'k' }), slow);
  assert.ok(jobs.cancel(slow));
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(jobs.get(ok).status, 'done');
  assert.equal(jobs.get(ok).result, 7);
  assert.equal(jobs.get(bad).status, 'error');
  assert.equal(jobs.get(bad).error.code, 'boom');
  assert.equal(jobs.get(slow).status, 'cancelled');
  assert.equal(jobs.cancel(ok), false);
  assert.equal(jobs.get('nope'), null);
});

test('normalizeProbe', () => {
  const p = normalizeProbe({
    format: { duration: '12.5', size: '1000', format_name: 'matroska,webm' },
    streams: [
      { codec_type: 'video', codec_name: 'h264', width: 1920, height: 1080, avg_frame_rate: '60000/1001' },
      { codec_type: 'audio', codec_name: 'aac', channels: 2, tags: { title: 'Game', language: 'und' } },
      { codec_type: 'audio', codec_name: 'aac', channels: 1, tags: { language: 'eng' } },
    ],
  }, 'x.mkv');
  assert.equal(p.duration, 12.5);
  assert.equal(p.video.fps, 59.94);
  assert.deepEqual(p.audio.map((a) => [a.index, a.title, a.lang]), [[0, 'Game', null], [1, null, 'eng']]);
});

test('normalizeProbe names tracks from the name tag and skips muxer placeholders', () => {
  const tags = (t) => ({ codec_type: 'audio', codec_name: 'aac', channels: 2, tags: { language: 'und', handler_name: 'SoundHandle', ...t } });
  const p = normalizeProbe({ streams: [tags({ name: 'System sounds' }), tags({ name: 'Microphone' }), tags({}), tags({ title: 'Game', name: 'x' })] });
  assert.deepEqual(p.audio.map((a) => a.title), ['System sounds', 'Microphone', null, 'Game']);
});

test('ffmpeg + ffprobe on a generated clip', { skip: !hasFfmpeg && 'ffmpeg not installed' }, async () => {
  const info = await ffmpegInfo();
  assert.ok(info.available && info.encoders.includes('libx264'));
  const p = await probe(sampleClip());
  assert.ok(Math.abs(p.duration - 6) < 0.3);
  assert.equal(p.audio.length, 3);
  assert.equal(p.audio[0].title, 'Game');
  assert.equal(p.video.width, 640);
});
