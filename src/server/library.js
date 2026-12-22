import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { isVideoFile } from '../core/media.js';
import { dataDir, pathKey } from './paths.js';

const SKIP_DIRS = new Set(['node_modules', '$recycle.bin', 'system volume information']);
const MAX_FILES = 20000;
const MAX_DEPTH = 8;

/** Ratings 0..10 keyed by normalized path, stored next to the settings. */
export class RatingStore {
  constructor(file = path.join(dataDir(), 'ratings.json')) {
    this.file = file;
    try {
      this.map = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      this.map = {};
    }
  }

  get(p) {
    return this.map[pathKey(p)] ?? 0;
  }

  set(p, rating) {
    const r = Math.max(0, Math.min(10, Math.round(Number(rating) || 0)));
    if (r === 0) delete this.map[pathKey(p)];
    else this.map[pathKey(p)] = r;
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.map));
    fs.renameSync(tmp, this.file);
    return r;
  }
}

/** Recursively list video files under every root. Unreadable folders are skipped. */
export async function scanRoots(roots, ratings) {
  const clips = [];
  const seen = new Set();
  async function walk(dir, root, depth) {
    if (clips.length >= MAX_FILES || depth > MAX_DEPTH) return;
    let entries;
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    const folder = path.relative(root, dir).split(path.sep).join('/');
    const files = [];
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (!e.name.startsWith('.') && !SKIP_DIRS.has(e.name.toLowerCase())) await walk(full, root, depth + 1);
      } else if (e.isFile() && isVideoFile(e.name)) {
        const key = pathKey(full);
        if (seen.has(key)) continue;
        seen.add(key);
        files.push({ full, name: e.name });
      }
    }
    const stats = await Promise.all(files.map((f) => fsp.stat(f.full).catch(() => null))); // null: vanished
    files.forEach(({ full, name }, i) => {
      const st = stats[i];
      if (st) clips.push({ path: full, name, root, folder, size: st.size, mtimeMs: st.mtimeMs, rating: ratings.get(full) });
    });
  }
  for (const r of roots) await walk(r, r, 0);
  return clips;
}
