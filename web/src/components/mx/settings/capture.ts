import { chordFromEvent, validateChord } from '@core/keybinds.js'

export type Capture =
  /** a bare modifier: keep waiting for the real key */
  | { kind: 'wait' }
  | { kind: 'cancel' }
  | { kind: 'error'; reason: 'conflict' | 'bad'; with?: string }
  | { kind: 'set'; chord: string }

interface KeyLike {
  code: string
  ctrlKey: boolean
  altKey: boolean
  shiftKey: boolean
  metaKey: boolean
}

/**
 * What a key press means while a shortcut is being recorded: Escape cancels, a lone Ctrl/Shift/Alt waits,
 * a browser-reserved chord (F5, Ctrl+W, ...) or one already used by another action is refused, anything else is taken.
 */
export function captureKey(e: KeyLike, action: string, bindings: Record<string, string>): Capture {
  if (e.code === 'Escape') return { kind: 'cancel' }
  const chord = chordFromEvent(e)
  if (!chord) return { kind: 'wait' }
  const v = validateChord(chord, bindings, action)
  if (v.ok) return { kind: 'set', chord }
  return v.reason === 'conflict' ? { kind: 'error', reason: 'conflict', with: v.with } : { kind: 'error', reason: 'bad' }
}
