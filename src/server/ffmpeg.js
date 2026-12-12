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

const HW = ['h264_nvenc', 'h264_qsv', 'h264_amf'];
let cached = null;

/** { available, version, ffmpeg, ffprobe, encoders } ; encoders lists only usable h264 encoders. */
export async function ffmpegInfo({ refresh = false } = {}) {
  if (cached && !refresh) return cached;
  const ffmpeg = findBinary('ffmpeg');
  const ffprobe = findBinary('ffprobe');
  if (!ffmpeg || !ffprobe) {
    return (cached = { available: false, version: null, ffmpeg, ffprobe, encoders: [] });
  }
  try {
    const { stdout } = await execFileP(ffmpeg, ['-hide_banner', '-version'], { windowsHide: true });
    const version = /version (\S+)/.exec(stdout)?.[1] ?? 'unknown';
    const { stdout: enc } = await execFileP(ffmpeg, ['-hide_banner', '-encoders'], { windowsHide: true, maxBuffer: 8e6 });
    const listed = new Set([...enc.matchAll(/^\s*V\S*\s+(\S+)/gm)].map((m) => m[1]));
    const candidates = ['libx264', ...HW].filter((e) => listed.has(e));
    const encoders = [];
    for (const e of candidates) if (e === 'libx264' || (await canEncode(ffmpeg, e))) encoders.push(e);
    return (cached = { available: true, version, ffmpeg, ffprobe, encoders });
  } catch {
    return (cached = { available: false, version: null, ffmpeg, ffprobe, encoders: [] });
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
  const info = await ffmpegInfo();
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
