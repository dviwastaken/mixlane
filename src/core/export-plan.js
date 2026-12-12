import { buildAudioGraph } from './filter.js';
import { computeExportDurationSeconds, computeVideoBitrateKbps } from './bitrate.js';
import { fmtSeconds } from './time.js';
import { extOf } from './media.js';

export const MIN_VIDEO_KBPS = 100;

/** Encoders we know how to drive. Availability is checked against `ffmpeg -encoders` elsewhere. */
export const ENCODERS = {
  libx264: { speed: ['-preset', 'veryfast'], quality: ['-crf', '23'], twoPass: true },
  h264_nvenc: { speed: ['-preset', 'p5'], quality: ['-rc', 'vbr', '-cq', '23', '-b:v', '0'], twoPass: false },
  h264_qsv: { speed: ['-preset', 'veryfast'], quality: ['-global_quality', '23'], twoPass: false },
  h264_amf: { speed: ['-quality', 'speed'], quality: ['-rc', 'cqp', '-qp_i', '23', '-qp_p', '23', '-qp_b', '23'], twoPass: false },
};

const FASTSTART = ['.mp4', '.m4v', '.mov'];

/**
 * Turn export options into ffmpeg argument lists (one per pass). Pure: no I/O.
 *
 * o.mode        'size'    re-encode video towards `targetMB`
 *               'quality' re-encode video at constant quality
 *               'copy'    keep the video stream untouched (cut on keyframes)
 * Returns { ok:true, duration, videoKbps, filter, passes:[{label,args}] }
 *      or { ok:false, code } with code in range | duration | size | silent
 */
export function buildExportPlan(o) {
  const {
    input, output, fullDuration, audioCount = 0, volumes = [], start = null, end = null,
    mode = 'size', targetMB = 25, encoder = 'libx264', audioKbps = 128, twoPass = false,
    loudnorm = false, dropMuted = true, passLog = 'mixlane2pass', nullSink = 'NUL',
  } = o;

  if (start != null && end != null && start >= end) return { ok: false, code: 'range' };
  const duration = computeExportDurationSeconds(fullDuration, start, end);
  if (!(duration > 0)) return { ok: false, code: 'duration' };

  const enc = ENCODERS[encoder] ?? ENCODERS.libx264;
  let videoKbps = null;
  if (mode === 'size') {
    videoKbps = Math.floor(computeVideoBitrateKbps(targetMB, duration, audioKbps));
    if (!(videoKbps >= MIN_VIDEO_KBPS)) return { ok: false, code: 'size' };
  }

  let graph = null;
  if (audioCount > 0) {
    graph = buildAudioGraph(audioCount, volumes, { dropMuted, loudnorm });
    if (!graph) return { ok: false, code: 'silent' };
  }

  const head = ['-hide_banner', '-nostdin', '-y'];
  if (start != null && start > 0) head.push('-ss', fmtSeconds(start));
  head.push('-i', input);
  if (start != null || end != null) head.push('-t', fmtSeconds(duration));

  const videoOpts = [];
  if (mode === 'copy') {
    videoOpts.push('-c:v', 'copy');
  } else {
    videoOpts.push('-c:v', encoder, ...enc.speed);
    if (mode === 'size') {
      videoOpts.push('-b:v', `${videoKbps}k`, '-maxrate', `${Math.ceil(videoKbps * 1.5)}k`, '-bufsize', `${videoKbps * 2}k`);
    } else {
      videoOpts.push(...enc.quality);
    }
    videoOpts.push('-pix_fmt', 'yuv420p');
  }

  const final = [...head, '-map', '0:v:0'];
  if (graph) {
    final.push('-filter_complex', graph.filter, '-map', `[${graph.label}]`);
  }
  final.push(...videoOpts);
  if (graph) final.push('-c:a', 'aac', '-b:a', `${audioKbps}k`);
  else final.push('-an');
  if (FASTSTART.includes(extOf(output))) final.push('-movflags', '+faststart');

  const passes = [];
  const doTwoPass = mode === 'size' && twoPass && enc.twoPass;
  if (doTwoPass) {
    const first = [...head, '-map', '0:v:0', ...videoOpts, '-an', '-pass', '1', '-passlogfile', passLog];
    first.push('-progress', 'pipe:1', '-nostats', '-f', 'null', nullSink);
    passes.push({ label: 'pass1', args: first });
    final.push('-pass', '2', '-passlogfile', passLog);
  }
  final.push('-progress', 'pipe:1', '-nostats', output);
  passes.push({ label: doTwoPass ? 'pass2' : 'encode', args: final });

  return { ok: true, duration, videoKbps, filter: graph?.filter ?? null, passes };
}
