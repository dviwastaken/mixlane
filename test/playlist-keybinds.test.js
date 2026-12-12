import test from 'node:test';
import assert from 'node:assert/strict';
import { sortClips, filterClips, neighbour, nextAfterEnd, cycleAutoplay } from '../src/core/playlist.js';
import { chordFromEvent, validateChord, matchAction, prettyChord, mergeBindings, DEFAULT_BINDINGS, ACTIONS } from '../src/core/keybinds.js';

const clips = [
  { path: 'c:/a/clip10.mp4', name: 'clip10.mp4', mtimeMs: 300, rating: 2 },
  { path: 'c:/a/clip2.mp4', name: 'clip2.mp4', mtimeMs: 100, rating: 9 },
  { path: 'c:/b/boss.mkv', name: 'boss.mkv', mtimeMs: 200, rating: 9 },
];

test('sort: natural name, chrono, rating desc', () => {
  assert.deepEqual(sortClips(clips, 'name').map((c) => c.name), ['boss.mkv', 'clip2.mp4', 'clip10.mp4']);
  assert.deepEqual(sortClips(clips, 'chrono').map((c) => c.mtimeMs), [100, 200, 300]);
  assert.deepEqual(sortClips(clips, 'rating', -1).map((c) => c.name), ['boss.mkv', 'clip2.mp4', 'clip10.mp4']);
});

test('filter by text and rating', () => {
  assert.equal(filterClips(clips, { text: '/b/' }).length, 1);
  assert.equal(filterClips(clips, { minRating: 5 }).length, 2);
  assert.equal(filterClips(clips, { text: 'CLIP', minRating: 5 }).length, 1);
});

test('neighbour and autoplay', () => {
  const l = sortClips(clips, 'name');
  assert.equal(neighbour(l, 'c:/a/clip2.mp4', 'forward').name, 'clip10.mp4');
  assert.equal(neighbour(l, 'c:/b/boss.mkv', 'backward'), null);
  assert.equal(nextAfterEnd(l, 'c:/a/clip2.mp4', 'off'), null);
  assert.equal(nextAfterEnd(l, 'c:/a/clip2.mp4', 'backward').name, 'boss.mkv');
  assert.equal(neighbour(l, 'missing', 'forward'), null);
  assert.equal(cycleAutoplay('off'), 'forward');
  assert.equal(cycleAutoplay('backward'), 'off');
});

test('chordFromEvent', () => {
  assert.equal(chordFromEvent({ code: 'KeyE', ctrlKey: true }), 'Ctrl+KeyE');
  assert.equal(chordFromEvent({ code: 'ArrowLeft', shiftKey: true }), 'Shift+ArrowLeft');
  assert.equal(chordFromEvent({ code: 'ShiftLeft', shiftKey: true }), null);
});

test('validateChord', () => {
  const b = { ...DEFAULT_BINDINGS };
  assert.deepEqual(validateChord('KeyQ', b, 'fullscreen'), { ok: true });
  assert.equal(validateChord('Space', b, 'fullscreen').reason, 'conflict');
  assert.equal(validateChord('Space', b, 'fullscreen').with, 'playPause');
  assert.equal(validateChord('Space', b, 'playPause').ok, true);
  assert.equal(validateChord('F5', b, 'fullscreen').reason, 'reserved');
  assert.equal(validateChord(null, b, 'fullscreen').reason, 'modifier-only');
});

test('defaults are unique and complete', () => {
  assert.equal(ACTIONS.length, 12);
  assert.equal(new Set(Object.values(DEFAULT_BINDINGS)).size, 12);
  assert.equal(matchAction('Space', DEFAULT_BINDINGS), 'playPause');
  assert.equal(prettyChord('Ctrl+KeyE'), 'Ctrl + E');
  assert.equal(prettyChord('Shift+ArrowLeft'), 'Shift + ←');
});

test('mergeBindings drops junk and duplicates', () => {
  const m = mergeBindings({ fullscreen: 'Space', bogus: 'KeyZ', openExport: 'F5', speedUp: 'KeyU' });
  assert.equal(m.fullscreen, 'KeyF'); // duplicate of playPause -> default kept
  assert.equal(m.openExport, DEFAULT_BINDINGS.openExport); // reserved -> default
  assert.equal(m.speedUp, 'KeyU');
  assert.ok(!('bogus' in m));
});
