import fs from 'node:fs';
import path from 'node:path';
import { isVideoFile } from '../src/core/media.js';

/**
 * Video files named on a command line (a double click, "Open with Mixlane", `Mixlane.exe clip.mkv`).
 * Flags, the executable and anything that is not an existing video file are ignored; relative paths are
 * resolved against `cwd`. Each file appears once, in order.
 */
export function filesFromArgv(argv, cwd = process.cwd()) {
  const out = [];
  for (const arg of argv) {
    if (typeof arg !== 'string' || arg.startsWith('-') || !isVideoFile(arg)) continue;
    const full = path.resolve(cwd, arg);
    let ok = false;
    try { ok = fs.statSync(full).isFile(); } catch { /* not there */ }
    if (ok && !out.includes(full)) out.push(full);
  }
  return out;
}
