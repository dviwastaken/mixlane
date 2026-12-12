import test from 'node:test';
import assert from 'node:assert/strict';
import { buildExportPlan } from '../src/core/export-plan.js';

const base = { input: 'in.mkv', output: 'out.mp4', fullDuration: 60, audioCount: 2, volumes: [1, 0.5] };

test('size mode, trimmed, two tracks', () => {
  const p = buildExportPlan({ ...base, start: 5, end: 35, targetMB: 25 });
  assert.ok(p.ok);
  assert.equal(p.duration, 30);
  assert.equal(p.passes.length, 1);
  const a = p.passes[0].args;
  assert.deepEqual(a.slice(0, 7), ['-hide_banner', '-nostdin', '-y', '-ss', '5', '-i', 'in.mkv']);
  assert.ok(a.includes('-t') && a[a.indexOf('-t') + 1] === '30');
  assert.ok(a[a.indexOf('-b:v') + 1].endsWith('k'));
  assert.equal(a[a.indexOf('-map') + 1], '0:v:0');
  assert.ok(a.includes('-filter_complex') && a.includes('[mixedaudio]'));
  assert.ok(a.includes('+faststart'));
  assert.equal(a.at(-1), 'out.mp4');
});

test('bitrate meets the target size', () => {
  const p = buildExportPlan({ ...base, targetMB: 25 });
  const bits = (p.videoKbps + 128) * 1000 * 60;
  assert.ok(bits <= 25 * 8 * 1024 * 1024 && bits > 24 * 8 * 1024 * 1024);
});

test('two-pass produces two passes with shared log', () => {
  const p = buildExportPlan({ ...base, twoPass: true, passLog: 'L' });
  assert.deepEqual(p.passes.map((x) => x.label), ['pass1', 'pass2']);
  const [one, two] = p.passes.map((x) => x.args);
  assert.ok(one.includes('-an') && one.includes('-f') && one.at(-1) === 'NUL');
  assert.ok(!one.includes('-filter_complex'));
  assert.equal(two[two.indexOf('-pass') + 1], '2');
  assert.equal(two[two.indexOf('-passlogfile') + 1], 'L');
});

test('hardware encoders never get two-pass', () => {
  const p = buildExportPlan({ ...base, encoder: 'h264_nvenc', twoPass: true });
  assert.equal(p.passes.length, 1);
  assert.ok(p.passes[0].args.includes('h264_nvenc'));
});

test('copy mode keeps video, quality mode uses crf', () => {
  const c = buildExportPlan({ ...base, mode: 'copy' }).passes[0].args;
  assert.ok(c.includes('copy') && !c.includes('-pix_fmt') && !c.includes('-b:v'));
  const q = buildExportPlan({ ...base, mode: 'quality' }).passes[0].args;
  assert.equal(q[q.indexOf('-crf') + 1], '23');
});

test('errors', () => {
  assert.equal(buildExportPlan({ ...base, start: 10, end: 5 }).code, 'range');
  assert.equal(buildExportPlan({ ...base, start: 90 }).code, 'duration');
  assert.equal(buildExportPlan({ ...base, fullDuration: 3600, targetMB: 1 }).code, 'size');
  assert.equal(buildExportPlan({ ...base, volumes: [0, 0] }).code, 'silent');
});

test('no audio track -> -an and no filter', () => {
  const a = buildExportPlan({ ...base, audioCount: 0, volumes: [] }).passes[0].args;
  assert.ok(a.includes('-an') && !a.includes('-filter_complex'));
});

test('mkv output has no faststart', () => {
  const a = buildExportPlan({ ...base, output: 'x.mkv' }).passes[0].args;
  assert.ok(!a.includes('+faststart'));
});
