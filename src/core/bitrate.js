/**
 * Length of the exported part. `start` / `end` are seconds or null when unset.
 * Result is never negative.
 */
export function computeExportDurationSeconds(fullSec, start = null, end = null) {
  if (start != null && end != null) return Math.max(0, end - start);
  if (end != null) return Math.max(0, Math.min(end, fullSec));
  if (start != null) return Math.max(0, fullSec - start);
  return fullSec;
}

/** Video bitrate (kbps) that lands a file of `targetMB` after audio is reserved. */
export function computeVideoBitrateKbps(targetMB, durationSec, audioKbps) {
  if (!(durationSec > 0)) return 0;
  const totalBitsPerSec = (targetMB * 8 * 1024 * 1024) / durationSec;
  return (totalBitsPerSec - audioKbps * 1000) / 1000;
}
