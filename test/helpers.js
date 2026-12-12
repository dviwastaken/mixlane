import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { findBinary } from '../src/server/ffmpeg.js';

export const hasFfmpeg = !!(findBinary('ffmpeg') && findBinary('ffprobe'));

/** 6 s test clip: 640x360 video, three sine audio tracks (220 / 440 / 880 Hz) with titles. */
export function sampleClip() {
  const dir = path.join(os.tmpdir(), 'mixlane-test');
  fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, 'sample.mkv');
  if (fs.existsSync(out)) return out;
  const r = spawnSync(findBinary('ffmpeg'), [
    '-hide_banner', '-v', 'error', '-y',
    '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=30:duration=6',
    '-f', 'lavfi', '-i', 'sine=f=220:duration=6',
    '-f', 'lavfi', '-i', 'sine=f=440:duration=6',
    '-f', 'lavfi', '-i', 'sine=f=880:duration=6',
    '-map', '0:v', '-map', '1:a', '-map', '2:a', '-map', '3:a',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac',
    '-metadata:s:a:0', 'title=Game', '-metadata:s:a:1', 'title=Mic', '-metadata:s:a:2', 'title=Discord',
    '-metadata:s:a:1', 'language=eng', out,
  ], { windowsHide: true });
  if (r.status !== 0) throw new Error(`sample failed: ${r.stderr}`);
  return out;
}
