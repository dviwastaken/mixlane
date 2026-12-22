import { spawn, execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileP = promisify(execFile);
const EXE = process.platform === 'win32' ? '.exe' : '';

export function findBinary(name) {
  const env = process.env[`MIXLANE_${name.toUpperCase()}`];
  if (env && fs.existsSync(env)) return env;
  const extra = process.env.LOCALAPPDATA ? [path.join(process.env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links')] : [];
  for (const dir of [...(process.env.PATH || '').split(path.delimiter), ...extra]) {
    if (!dir) continue;
    const p = path.join(dir.replace(/^"|"$/g, ''), name + EXE);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

let paths = null;

/** Where the two programs are, without running them: all that opening a clip needs to know. */
export function ffmpegPaths() {
  if (paths?.available) return paths;
  const ffmpeg = findBinary('ffmpeg');
  const ffprobe = findBinary('ffprobe');
  return (paths = { ffmpeg, ffprobe, available: !!(ffmpeg && ffprobe) });
}

const HW = ['h264_nvenc', 'h264_qsv', 'h264_amf'];
let detecting = null;
let detected = null;

/** The last finished ffmpegInfo(), or null while nobody has asked for it yet. */
export const ffmpegDetected = () => detected;

/**
 * { available, version, ffmpeg, ffprobe, encoders } ; encoders lists only usable h264 encoders.
 * Runs ffmpeg several times (about half a second), so nothing on the way to playing a clip may wait for it.
 */
export function ffmpegInfo({ refresh = false } = {}) {
  if (refresh) paths = detecting = null;
  if (!detecting) {
    const mine = detect().then((info) => {
      if (detecting === mine) detected = info;
      if (!info.available) detecting = null; // look again next time: it may have been installed meanwhile
      return info;
    });
    detecting = mine;
  }
  return detecting;
}

async function detect() {
  const { available, ffmpeg, ffprobe } = ffmpegPaths();
  const none = { available: false, version: null, ffmpeg, ffprobe, encoders: [] };
  if (!available) return none;
  try {
    // without -hide_banner the version is printed (to stderr) by the same run
    const { stdout, stderr } = await execFileP(ffmpeg, ['-encoders'], { windowsHide: true, maxBuffer: 8e6 });
    const version = /version (\S+)/.exec(stderr)?.[1] ?? 'unknown';
    const listed = new Set([...stdout.matchAll(/^\s*V\S*\s+(\S+)/gm)].map((m) => m[1]));
    const candidates = ['libx264', ...HW].filter((e) => listed.has(e));
    const usable = await Promise.all(candidates.map((e) => e === 'libx264' || canEncode(ffmpeg, e)));
    return { available: true, version, ffmpeg, ffprobe, encoders: candidates.filter((_, i) => usable[i]) };
  } catch {
    return none;
  }
}

/** Hardware encoders are listed even without the hardware; try a 1-frame encode. */
async function canEncode(ffmpeg, encoder) {
  try {
    await execFileP(
      ffmpeg,
      ['-hide_banner', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=256x144:d=0.1', '-frames:v', '1',
        '-c:v', encoder, '-f', 'null', '-'],
      { windowsHide: true, timeout: 15000 },
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Run ffmpeg with `-progress pipe:1` parsing.
 * opts: { duration, onProgress(0..1), signal }. Resolves { code, stderrTail } ; rejects on spawn failure.
 */
export async function runFfmpeg(args, { duration = 0, onProgress, signal } = {}) {
  const info = ffmpegPaths();
  if (!info.available) throw new Error('ffmpeg-missing');
  return new Promise((resolve, reject) => {
    const child = spawn(info.ffmpeg, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let tail = '';
    let buf = '';
    child.stderr.on('data', (d) => {
      tail = (tail + d.toString()).slice(-4000);
    });
    child.stdout.on('data', (d) => {
      buf += d.toString();
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        const m = /^out_time_(?:us|ms)=(\d+)/.exec(line);
        if (m && duration > 0 && onProgress) onProgress(Math.min(1, Number(m[1]) / 1e6 / duration));
      }
    });
    const onAbort = () => child.kill();
    signal?.addEventListener('abort', onAbort, { once: true });
    child.on('error', reject);
    child.on('close', (code) => {
      signal?.removeEventListener('abort', onAbort);
      resolve({ code: signal?.aborted ? -1 : code, stderrTail: tail.trim() });
    });
  });
}
