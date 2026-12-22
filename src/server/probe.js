import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import { ffmpegPaths } from './ffmpeg.js';
import { pathKey } from './paths.js';

const execFileP = promisify(execFile);

/** Muxer placeholders that say nothing about the track ("SoundHandle" in MP4, "Core Media Audio" from QuickTime). */
const GENERIC_NAME = /^(sound|audio)\s*handler?$|^core media audio$/i;

/** Track name: `title`, else `name` (ShadowPlay writes "System sounds" / "Microphone" there), else a non-generic handler name. */
const trackTitle = (tags = {}) =>
  [tags.title, tags.name, tags.handler_name].map((v) => String(v ?? '').trim()).find((v) => v && !GENERIC_NAME.test(v)) ?? null;

/** Normalize ffprobe JSON. Pure, exported for tests. */
export function normalizeProbe(json, filePath = '') {
  const streams = json.streams ?? [];
  const v = streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
  const audio = streams
    .filter((s) => s.codec_type === 'audio')
    .map((s, i) => ({
      index: i,
      codec: s.codec_name,
      profile: s.profile ?? null,
      channels: s.channels ?? 0,
      lang: s.tags?.language && s.tags.language !== 'und' ? s.tags.language : null,
      title: trackTitle(s.tags),
    }));
  const fps = (() => {
    const [a, b] = String(v?.avg_frame_rate ?? '0/1').split('/').map(Number);
    return b ? a / b : 0;
  })();
  return {
    path: filePath,
    duration: Number(json.format?.duration ?? v?.duration ?? 0),
    size: Number(json.format?.size ?? 0),
    container: json.format?.format_name ?? null,
    video: v ? { codec: v.codec_name, width: v.width, height: v.height, fps: Math.round(fps * 100) / 100 } : null,
    audio,
  };
}

const MAX_CACHED = 200;
const cache = new Map(); // path + size + mtime -> promise; opening a clip asks for the same file several times

/** What a media file contains. Runs ffprobe once per version of the file. */
export async function probe(filePath) {
  const st = await fs.stat(filePath);
  const key = `${pathKey(filePath)}|${st.size}|${st.mtimeMs}`;
  let hit = cache.get(key);
  if (!hit) {
    hit = runProbe(filePath);
    cache.set(key, hit);
    hit.catch(() => cache.delete(key));
    if (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value);
  }
  return hit;
}

async function runProbe(filePath) {
  const info = ffmpegPaths();
  if (!info.available) throw new Error('ffmpeg-missing');
  const { stdout } = await execFileP(
    info.ffprobe,
    ['-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', filePath],
    { windowsHide: true, maxBuffer: 16e6 },
  );
  return normalizeProbe(JSON.parse(stdout), filePath);
}
