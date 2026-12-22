import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { tmpDir } from './paths.js';
import { runFfmpeg } from './ffmpeg.js';
import { probe } from './probe.js';
import { JobError } from './jobs.js';

export function cacheKey(filePath, stat) {
  return createHash('sha1').update(`${path.resolve(filePath)}|${stat.size}|${stat.mtimeMs}`).digest('hex').slice(0, 16);
}

export const CACHE_FILE = /^(a\d{1,3}\.(webm|m4a)|proxy\.mp4)$/;
export const CACHE_KEY = /^[0-9a-f]{16}$/;

export function cacheFile(key, name) {
  return path.join(tmpDir('cache', key), name);
}

/** Mark a cache folder as used, so pruneCache() keeps the clip that is playing. */
function touch(key) {
  const now = new Date();
  fs.utimesSync(tmpDir('cache', key), now, now);
}

async function pool(items, limit, worker) {
  let next = 0;
  const run = async () => {
    while (next < items.length) await worker(items[next++]);
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
}

/**
 * Streams the browser plays as they are: copying takes a moment and loses nothing. The rest is encoded to stereo Opus;
 * mono too, because ffmpeg lowers it by 3 dB when it spreads it over two channels and the browser does not.
 */
const copyable = (a) => a?.codec === 'aac' && a.profile === 'LC' && a.channels === 2;

/**
 * Give every audio stream of a clip its own file so the browser can play and mix them in sync (browsers expose
 * only one audio track of a container): stereo AAC is copied, anything else becomes Opus.
 * Returns { key, tracks: [{ index, file }] }; finished files are reused.
 */
export async function extractTracks(filePath, audioCount, ctx) {
  const stat = fs.statSync(filePath);
  const key = cacheKey(filePath, stat);
  touch(key);
  const done = (i) => [`a${i}.m4a`, `a${i}.webm`].find((f) => fs.existsSync(cacheFile(key, f)));
  const tracks = Array.from({ length: audioCount }, (_, i) => ({ index: i, file: done(i) }));
  const missing = () => tracks.filter((t) => !t.file);
  if (!missing().length) return { key, tracks };

  const info = await probe(filePath);
  const input = ['-hide_banner', '-nostdin', '-y', '-v', 'error', '-i', filePath];
  const part = (t, ext) => cacheFile(key, `a${t.index}.part.${ext}`);
  const keep = (t, ext) => {
    const file = `a${t.index}.${ext}`;
    fs.renameSync(part(t, ext), cacheFile(key, file));
    t.file = file;
  };

  const copies = missing().filter((t) => copyable(info.audio[t.index]));
  if (copies.length) { // one run reads the clip once, however many tracks it has
    const r = await runFfmpeg(
      [...input, ...copies.flatMap((t) => ['-map', `0:a:${t.index}`, '-c', 'copy', '-map_chapters', '-1', '-movflags', '+faststart', '-f', 'mp4', part(t, 'm4a')])],
      { signal: ctx.signal },
    );
    if (r.code === 0) copies.forEach((t) => keep(t, 'm4a'));
    else {
      copies.forEach((t) => fs.rmSync(part(t, 'm4a'), { force: true }));
      if (ctx.signal.aborted) throw new Error('cancelled');
      // a damaged or unusual stream: encoding below may still make sense of it
    }
  }

  const todo = missing();
  const progress = new Map(todo.map((t) => [t.index, 0]));
  const report = () => ctx.setProgress([...progress.values()].reduce((a, b) => a + b, 0) / Math.max(1, todo.length));
  await pool(todo, 3, async (t) => {
    const r = await runFfmpeg(
      [...input, '-map', `0:a:${t.index}`, '-vn',
        '-c:a', 'libopus', '-b:a', '96k', '-ar', '48000', '-ac', '2', '-progress', 'pipe:1', '-nostats', part(t, 'webm')],
      { duration: info.duration, signal: ctx.signal, onProgress: (p) => { progress.set(t.index, p); report(); } },
    );
    if (r.code !== 0) {
      fs.rmSync(part(t, 'webm'), { force: true });
      if (ctx.signal.aborted) throw new Error('cancelled');
      throw new JobError('ffmpeg-failed', r.stderrTail);
    }
    keep(t, 'webm');
  });
  return { key, tracks };
}

/** H.264 720p video-only copy for codecs the browser cannot decode (HEVC, AV1, ...). */
export async function makeProxy(filePath, ctx) {
  const stat = fs.statSync(filePath);
  const key = cacheKey(filePath, stat);
  touch(key);
  const out = cacheFile(key, 'proxy.mp4');
  if (fs.existsSync(out)) return { key, file: 'proxy.mp4' };
  const info = await probe(filePath);
  const part = `${out}.part.mp4`;
  const r = await runFfmpeg(
    ['-hide_banner', '-nostdin', '-y', '-v', 'error', '-i', filePath, '-map', '0:v:0', '-an',
      '-vf', "scale=-2:'min(720,ih)'", '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26',
      '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-progress', 'pipe:1', '-nostats', part],
    { duration: info.duration, signal: ctx.signal, onProgress: (p) => ctx.setProgress(p) },
  );
  if (r.code !== 0) {
    fs.rmSync(part, { force: true });
    if (ctx.signal.aborted) throw new Error('cancelled');
    throw new JobError('ffmpeg-failed', r.stderrTail);
  }
  fs.renameSync(part, out);
  return { key, file: 'proxy.mp4' };
}

/** Drop cache folders not touched for `maxAgeMs`. */
export function pruneCache(maxAgeMs = 7 * 24 * 3600_000) {
  const root = tmpDir('cache');
  for (const d of fs.readdirSync(root)) {
    const p = path.join(root, d);
    try {
      if (Date.now() - fs.statSync(p).mtimeMs > maxAgeMs) fs.rmSync(p, { recursive: true, force: true });
    } catch { /* in use or gone */ }
  }
}
