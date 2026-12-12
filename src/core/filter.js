const LIMITER = 'alimiter=limit=0.98:attack=0.1:release=50:level=0';
const LOUDNORM = 'loudnorm=I=-16:TP=-1.5:LRA=11';
const MUTE_EPS = 0.0005;

export const MIX_LABEL = 'mixedaudio';

/** "0.5", "1", "1.25": at most two decimals, invariant dot. */
export function fmtVolume(v) {
  return String(Number(v.toFixed(2)));
}

/**
 * Build an ffmpeg -filter_complex graph that mixes the audio streams of input 0.
 * volumes[i] is the linear gain of audio stream i (missing entries mean 1).
 *
 * options.dropMuted  skip tracks at volume 0 (default true)
 * options.loudnorm   normalize loudness after the mix
 *
 * Returns { filter, label, used } or null when nothing audible is left.
 * `used` lists the audio stream indices that are part of the mix.
 */
export function buildAudioGraph(streamCount, volumes = [], { dropMuted = true, loudnorm = false } = {}) {
  if (!(streamCount > 0)) return null;
  const used = [];
  for (let i = 0; i < streamCount; i++) {
    const v = volumes[i] ?? 1;
    if (dropMuted && v <= MUTE_EPS) continue;
    used.push(i);
  }
  if (used.length === 0) return null;

  const parts = used.map((i, k) => `[0:a:${i}]volume=${fmtVolume(volumes[i] ?? 1)}[a${k}]`);
  const boosted = used.some((i) => (volumes[i] ?? 1) > 1);
  const tail = [];
  if (used.length > 1) {
    parts.push(`${used.map((_, k) => `[a${k}]`).join('')}amix=inputs=${used.length}:normalize=0:duration=longest[m]`);
  } else {
    parts.push('[a0]anull[m]');
  }
  // A sum of tracks (or a boosted track) can clip: guard once, after the mix.
  if (used.length > 1 || boosted) tail.push(LIMITER);
  if (loudnorm) tail.push(LOUDNORM);
  parts.push(`[m]${tail.length ? tail.join(',') : 'anull'}[${MIX_LABEL}]`);
  return { filter: parts.join(';'), label: MIX_LABEL, used };
}
