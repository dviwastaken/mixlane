import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { buildExportPlan } from '../core/export-plan.js';
import { outputExtension, withExtension } from '../core/media.js';
import { ffmpegInfo, runFfmpeg } from './ffmpeg.js';
import { probe } from './probe.js';
import { tmpDir, pathKey } from './paths.js';
import { copyFileToClipboard } from './clipboard.js';
import { JobError } from './jobs.js';

/**
 * Run one export.
 * req: { path, volumes, start, end, mode, targetMB, encoder, audioKbps, twoPass, loudnorm, dropMuted,
 *        outputPath (null = clipboard only), copyToClipboard }
 * Resolves { output, bytes, notice, clipboard } or throws JobError(code, detail).
 */
export async function runExport(req, ctx, { copy = copyFileToClipboard } = {}) {
  const info = await ffmpegInfo();
  if (!info.available) throw new JobError('ffmpeg-missing');
  if (req.encoder && req.encoder !== 'libx264' && !info.encoders.includes(req.encoder)) {
    throw new JobError('encoder-unavailable', req.encoder);
  }

  const media = await probe(req.path);
  if (!media.video) throw new JobError('no-video');
  if (!(media.duration > 0)) throw new JobError('duration');

  const clipboardOnly = !req.outputPath;
  const baseName = path.parse(req.path).name;
  let output = req.outputPath;
  let notice = null;
  if (clipboardOnly) {
    output = path.join(tmpDir('exports'), `${baseName}_MIXED-${randomBytes(3).toString('hex')}.mp4`);
  } else {
    if (!path.isAbsolute(output)) throw new JobError('bad-output');
    const { ext, changed } = outputExtension(output);
    if (changed) {
      output = withExtension(output, ext);
      notice = { extChanged: ext };
    }
    if (pathKey(output) === pathKey(req.path)) throw new JobError('same-file');
    if (!fs.existsSync(path.dirname(output))) throw new JobError('bad-output');
  }

  const passDir = tmpDir('pass', randomBytes(4).toString('hex'));
  const plan = buildExportPlan({
    input: req.path, output, fullDuration: media.duration, audioCount: media.audio.length,
    volumes: req.volumes ?? [], start: req.start ?? null, end: req.end ?? null,
    mode: req.mode, targetMB: req.targetMB, encoder: req.encoder, audioKbps: req.audioKbps,
    twoPass: req.twoPass, loudnorm: req.loudnorm, dropMuted: req.dropMuted,
    passLog: path.join(passDir, 'x264'), nullSink: process.platform === 'win32' ? 'NUL' : '/dev/null',
  });
  if (!plan.ok) {
    fs.rmSync(passDir, { recursive: true, force: true });
    throw new JobError(plan.code);
  }

  const part = `${output}.part${path.extname(output)}`;
  try {
    const weights = plan.passes.length === 2 ? [0.4, 0.6] : [1];
    let done = 0;
    for (const [i, pass] of plan.passes.entries()) {
      ctx.setMessage(pass.label);
      const args = [...pass.args];
      if (i === plan.passes.length - 1) args[args.length - 1] = part;
      const r = await runFfmpeg(args, {
        duration: plan.duration, signal: ctx.signal,
        onProgress: (p) => ctx.setProgress(done + p * weights[i]),
      });
      if (ctx.signal.aborted) throw new Error('cancelled');
      if (r.code !== 0) throw new JobError('ffmpeg-failed', r.stderrTail);
      done += weights[i];
    }
    if (!fs.existsSync(part) || fs.statSync(part).size === 0) throw new JobError('no-output');
    fs.renameSync(part, output);
  } catch (e) {
    fs.rmSync(part, { force: true });
    throw e;
  } finally {
    fs.rmSync(passDir, { recursive: true, force: true });
  }

  const bytes = fs.statSync(output).size;
  let clipboard = false;
  if (clipboardOnly || req.copyToClipboard) {
    try {
      await copy(output);
      clipboard = true;
    } catch (e) {
      // The file is fine; only the copy failed. Report it instead of failing the export.
      notice = { ...(notice ?? {}), clipboardFailed: String(e.message ?? e) };
    }
  }
  return { output, bytes, targetBytes: req.mode === 'size' ? req.targetMB * 1024 * 1024 : null, notice, clipboard, kept: !clipboardOnly };
}

/** Remove clipboard-export temp files older than `maxAgeMs`. */
export function cleanupExports(maxAgeMs = 24 * 3600_000) {
  const dir = tmpDir('exports');
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    try {
      if (Date.now() - fs.statSync(p).mtimeMs > maxAgeMs) fs.rmSync(p, { force: true });
    } catch { /* locked */ }
  }
}
