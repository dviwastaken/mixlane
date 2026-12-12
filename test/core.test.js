import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTimeInput, formatClock, fmtSeconds } from '../src/core/time.js';
import { computeExportDurationSeconds, computeVideoBitrateKbps } from '../src/core/bitrate.js';
import { outputExtension, isVideoFile, withExtension } from '../src/core/media.js';
import { buildAudioGraph, fmtVolume } from '../src/core/filter.js';

test('parseTimeInput forms', () => {
  assert.equal(parseTimeInput('45'), 45);
  assert.equal(parseTimeInput(' 1,5 '), 1.5);
  assert.equal(parseTimeInput('1:30'), 90);
  assert.equal(parseTimeInput('01:02:03.5'), 3723.5);
  assert.equal(parseTimeInput('90:00'), 5400);
});

test('parseTimeInput errors', () => {
  assert.throws(() => parseTimeInput(''), /empty/);
  assert.throws(() => parseTimeInput('abc'), /Invalid time format/);
  assert.throws(() => parseTimeInput('1:99'), /Invalid time format/);
  assert.throws(() => parseTimeInput('-5'), /Invalid time format/);
  assert.throws(() => parseTimeInput('1:2:3:4'), /Invalid time format/);
});

test('formatClock / fmtSeconds', () => {
  assert.equal(formatClock(75), '1:15');
  assert.equal(formatClock(3725), '1:02:05');
  assert.equal(formatClock(-3), '0:00');
  assert.equal(fmtSeconds(12.3456), '12.346');
  assert.equal(fmtSeconds(30), '30');
});

test('export duration', () => {
  assert.equal(computeExportDurationSeconds(100), 100);
  assert.equal(computeExportDurationSeconds(100, 10, 40), 30);
  assert.equal(computeExportDurationSeconds(100, null, 40), 40);
  assert.equal(computeExportDurationSeconds(100, 30, null), 70);
  assert.equal(computeExportDurationSeconds(100, 120, null), 0);
  assert.equal(computeExportDurationSeconds(100, null, 500), 100);
});

test('video bitrate reserves audio', () => {
  // 25 MB over 30 s, 128 kbps audio
  const k = computeVideoBitrateKbps(25, 30, 128);
  assert.ok(Math.abs(k - ((25 * 8 * 1024 * 1024) / 30 - 128000) / 1000) < 1e-9);
  assert.ok(k > 6000 && k < 7000);
  assert.equal(computeVideoBitrateKbps(25, 0, 128), 0);
  assert.ok(computeVideoBitrateKbps(1, 3600, 128) < 0);
});

test('output extension', () => {
  assert.deepEqual(outputExtension('a/b.MKV'), { ext: '.mkv', changed: false });
  assert.deepEqual(outputExtension('a/b.webm'), { ext: '.mp4', changed: true });
  assert.deepEqual(outputExtension('noext'), { ext: '.mp4', changed: true });
  assert.equal(withExtension('c:\\x\\clip.avi', '.mp4'), 'c:\\x\\clip.mp4');
  assert.equal(withExtension('c:\\x.y\\clip', '.mp4'), 'c:\\x.y\\clip.mp4');
  assert.ok(isVideoFile('x.m2ts') && !isVideoFile('x.txt'));
});

test('audio graph: two tracks', () => {
  const g = buildAudioGraph(2, [1, 0.5]);
  assert.equal(
    g.filter,
    '[0:a:0]volume=1[a0];[0:a:1]volume=0.5[a1];[a0][a1]amix=inputs=2:normalize=0:duration=longest[m];' +
      '[m]alimiter=limit=0.98:attack=0.1:release=50:level=0[mixedaudio]',
  );
  assert.deepEqual(g.used, [0, 1]);
});

test('audio graph: single plain track has no limiter', () => {
  const g = buildAudioGraph(1, [1]);
  assert.equal(g.filter, '[0:a:0]volume=1[a0];[a0]anull[m];[m]anull[mixedaudio]');
});

test('audio graph: boosted single track gets limiter', () => {
  assert.match(buildAudioGraph(1, [1.5]).filter, /alimiter/);
});

test('audio graph: muted tracks dropped, nothing left -> null', () => {
  const g = buildAudioGraph(3, [1, 0, 0.8]);
  assert.deepEqual(g.used, [0, 2]);
  assert.match(g.filter, /\[0:a:2\]volume=0.8\[a1\]/);
  assert.equal(buildAudioGraph(2, [0, 0]), null);
  assert.equal(buildAudioGraph(0, []), null);
  assert.deepEqual(buildAudioGraph(2, [0, 1], { dropMuted: false }).used, [0, 1]);
});

test('audio graph: loudnorm and defaults', () => {
  assert.match(buildAudioGraph(2, [], { loudnorm: true }).filter, /loudnorm=I=-16/);
  assert.equal(fmtVolume(0.456), '0.46');
  assert.equal(fmtVolume(2), '2');
});
