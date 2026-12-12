/** Pure mixing rules, separate from Web Audio so they can be tested and reused by the export. */

export const MAX_VOLUME = 2

export const clampVolume = (v: number) => Math.max(0, Math.min(MAX_VOLUME, v))

/**
 * Linear gain per track as it is heard: muted tracks are silent; when any track is soloed,
 * every track that is not soloed is silent too. An export must reproduce exactly this.
 */
export function effectiveVolumes(vols: readonly number[], muted: readonly boolean[], solo: readonly boolean[]): number[] {
  const anySolo = solo.some(Boolean)
  return vols.map((v, i) => (muted[i] || (anySolo && !solo[i]) ? 0 : v))
}
