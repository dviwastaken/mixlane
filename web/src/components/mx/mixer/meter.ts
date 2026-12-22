/** Level ladder maths: a 20-segment LED column on a dB scale. */

export const SEGMENTS = 20
/** first amber and first red segment (about -12.6 dB and -5 dB) */
export const AMBER_AT = 14
export const RED_AT = 17
export const FLOOR_DB = -48

/** Peak amplitude (0..1, can exceed 1 when boosted) to 0..1 on the ladder's dB scale. */
export function peakToNorm(peak: number): number {
  if (!(peak > 0)) return 0
  const db = 20 * Math.log10(peak)
  return Math.max(0, Math.min(1, (db - FLOOR_DB) / -FLOOR_DB))
}

export const litSegments = (norm: number): number => Math.round(Math.max(0, Math.min(1, norm)) * SEGMENTS)

export type SegmentKind = 'g' | 'a' | 'r'
export const segmentKind = (k: number): SegmentKind => (k >= RED_AT ? 'r' : k >= AMBER_AT ? 'a' : 'g')

/**
 * Fast attack, slower release, so a peak is seen and then falls. `reduced` skips the easing.
 * `frames`: how many 60 Hz frames went by, so the ladder moves the same on every screen.
 */
export function follow(current: number, target: number, reduced = false, frames = 1): number {
  if (reduced) return target
  return target + (current - target) * (1 - (target > current ? 0.55 : 0.12)) ** frames
}
