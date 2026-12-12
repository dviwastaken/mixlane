import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { filesFromArgv } from '../electron/launch-files.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mllaunch-'));
const touch = (name) => { const p = path.join(dir, name); fs.writeFileSync(p, 'x'); return p; };
const clip = touch('clip one.mkv');
const other = touch('b.MP4');
const note = touch('notes.txt');

test('picks existing video files and ignores flags, the executable and other files', () => {
  const argv = ['C:\\Program Files\\Mixlane\\Mixlane.exe', '--remote-debugging-port=9222', '--allow-file-access', clip, note, path.join(dir, 'missing.mkv')];
  assert.deepEqual(filesFromArgv(argv, dir), [clip]);
});

test('extensions are matched case-insensitively and order is kept', () => {
  assert.deepEqual(filesFromArgv([other, clip], dir), [other, clip]);
});

test('relative paths resolve against the working directory', () => {
  assert.deepEqual(filesFromArgv(['clip one.mkv'], dir), [clip]);
  assert.deepEqual(filesFromArgv([path.join('.', 'b.MP4')], dir), [other]);
});

test('a file named twice opens once', () => {
  assert.deepEqual(filesFromArgv([clip, clip, 'clip one.mkv'], dir), [clip]);
});

test('a folder that looks like a video name is not a file', () => {
  const d = path.join(dir, 'folder.mp4');
  fs.mkdirSync(d);
  assert.deepEqual(filesFromArgv([d], dir), []);
});

test('nothing in, nothing out', () => {
  assert.deepEqual(filesFromArgv([], dir), []);
  assert.deepEqual(filesFromArgv([undefined, null, 5], dir), []);
});
