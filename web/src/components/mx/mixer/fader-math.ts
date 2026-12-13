/** Fader maths shared by the vertical (desk) and horizontal (compact) layouts. */

export const MAX_PERCENT = 200
export const UNITY = 100
/** Space kept free at each end of the slot so the cap does not hang off it. */
export const INSET = { vertical: 6, horizontal: 8 } as const

export const clampPercent = (v: number) => Math.max(0, Math.min(MAX_PERCENT, Math.round(v)))

export type Orientation = 'vertical' | 'horizontal'

/** Percent (0..200) for a pointer position over the fader's box. Up and right are more. */
export function valueFromPointer(o: Orientation, rect: { left: number; top: number; width: number; height: number }, p: { x: number; y: number }): number {
  const inset = INSET[o]
  if (o === 'vertical') return clampPercent((1 - (p.y - rect.top - inset) / (rect.height - 2 * inset)) * MAX_PERCENT)
  return clampPercent(((p.x - rect.left - inset) / (rect.width - 2 * inset)) * MAX_PERCENT)
}

/** Keyboard: arrows nudge by `step`, PageUp/PageDown by four steps, Home/End jump to the ends. Null = not a fader key. */
export function valueFromKey(key: string, value: number, step: number): number | null {
  switch (key) {
    case 'ArrowUp': case 'ArrowRight': return clampPercent(value + step)
    case 'ArrowDown': case 'ArrowLeft': return clampPercent(value - step)
    case 'PageUp': return clampPercent(value + step * 4)
    case 'PageDown': return clampPercent(value - step * 4)
    case 'Home': return 0
    case 'End': return MAX_PERCENT
    default: return null
  }
}

/** Localised names for the two tracks recorders label themselves (ShadowPlay: "System sounds", "Microphone"). */
export interface KnownTracks {
  system: string
  mic: string
}

/** Display name of a track: its title (system sound and microphone in the UI language), else its language, else "Track n". */
export function trackName(a: { title: string | null; lang: string | null }, i: number, trackLabel: string, known?: KnownTracks): string {
  const title = a.title?.trim()
  if (title && known) {
    if (/^(system|sistem)(\s+(sounds?|audio|sesi|sesler))?$/i.test(title)) return known.system
    if (/^(mic|microphone|mikrofon)$/i.test(title)) return known.mic
  }
  return title || a.lang?.toUpperCase() || `${trackLabel} ${i + 1}`
}

/** Channel colour for track `i`, cycling through the six palette entries. */
export const channelColor = (i: number) => `var(--ch-${(i % 6) + 1})`
