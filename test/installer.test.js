import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { VIDEO_EXTS } from '../src/core/media.js';

const nsh = fs.readFileSync(new URL('../build/installer.nsh', import.meta.url), 'utf8');
const listed = (macro) => [...nsh.matchAll(new RegExp(`!insertmacro ${macro} "(\\.[a-z0-9]+)"`, 'g'))].map((m) => m[1]);

test('the right-click entry is added for every video format the app opens, and only those', () => {
  assert.deepEqual(listed('mixlaneVerb').sort(), [...VIDEO_EXTS].sort());
});

test('the uninstaller removes exactly what the installer adds', () => {
  assert.deepEqual(listed('mixlaneVerbRemove').sort(), listed('mixlaneVerb').sort());
});

test('the default player of a format is never touched: only SystemFileAssociations shell verbs are written', () => {
  const writes = [...nsh.matchAll(/(WriteRegStr|DeleteRegKey) SHELL_CONTEXT "([^"]+)"/g)].map((m) => m[2]);
  assert.ok(writes.length > 0);
  for (const key of writes) assert.match(key, /^Software\\Classes\\SystemFileAssociations\\\$\{EXT\}\\shell\\Mixlane/, key);
});

test('the command passes the clicked file to the app', () => {
  assert.match(nsh, /\\command" "" '"\$INSTDIR\\\$\{APP_EXECUTABLE_FILENAME\}" "%1"'/);
});

test('the installer script is UTF-8 with a byte order mark, so the Turkish label survives', () => {
  const raw = fs.readFileSync(new URL('../build/installer.nsh', import.meta.url));
  assert.deepEqual([...raw.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  assert.match(nsh, /Mixlane ile aç/);
});

test('the desktop shortcut is always created', () => {
  const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.build.nsis.createDesktopShortcut, 'always');
  assert.equal(pkg.build.nsis.shortcutName, 'Mixlane');
});
