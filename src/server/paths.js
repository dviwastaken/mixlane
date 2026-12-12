import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

export function dataDir() {
  const base =
    process.env.MIXLANE_DATA ||
    (process.platform === 'win32'
      ? path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'mixlane')
      : path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'mixlane'));
  fs.mkdirSync(base, { recursive: true });
  return base;
}

export function tmpDir(...sub) {
  const dir = path.join(process.env.MIXLANE_TMP || path.join(os.tmpdir(), 'mixlane'), ...sub);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/** Case-insensitive compare key for paths on Windows. */
export function pathKey(p) {
  const r = path.resolve(p);
  return process.platform === 'win32' ? r.toLowerCase() : r;
}

export function isInside(child, parent) {
  const c = pathKey(child);
  const p = pathKey(parent);
  return c === p || c.startsWith(p.endsWith(path.sep) ? p : p + path.sep);
}
