export const ACTIONS = [
  'playPause', 'seekBack', 'seekForward', 'seekBackLarge', 'seekForwardLarge',
  'prevClip', 'nextClip', 'speedDown', 'speedUp', 'fullscreen', 'openExport', 'toggleLibrary',
];

export const DEFAULT_BINDINGS = {
  playPause: 'Space',
  seekBack: 'ArrowLeft',
  seekForward: 'ArrowRight',
  seekBackLarge: 'Shift+ArrowLeft',
  seekForwardLarge: 'Shift+ArrowRight',
  prevClip: 'PageUp',
  nextClip: 'PageDown',
  speedDown: 'BracketLeft',
  speedUp: 'BracketRight',
  fullscreen: 'KeyF',
  openExport: 'Ctrl+KeyE',
  toggleLibrary: 'KeyL',
};

const MODIFIER_CODES = /^(Control|Shift|Alt|Meta|OS)(Left|Right)?$/;

/** Browser keys that must stay untouched. */
const RESERVED = new Set([
  'Escape', 'Tab', 'F5', 'F11', 'F12', 'Ctrl+KeyW', 'Ctrl+KeyT', 'Ctrl+KeyR', 'Ctrl+KeyN',
  'Alt+F4', 'Ctrl+Shift+KeyI', 'Ctrl+KeyQ', 'Enter',
]);

/** KeyboardEvent-like -> "Ctrl+Alt+Shift+Meta+Code", or null for a bare modifier. */
export function chordFromEvent(e) {
  if (!e?.code || MODIFIER_CODES.test(e.code)) return null;
  const mods = [];
  if (e.ctrlKey) mods.push('Ctrl');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');
  if (e.metaKey) mods.push('Meta');
  return [...mods, e.code].join('+');
}

export function validateChord(chord, bindings, action) {
  if (!chord) return { ok: false, reason: 'modifier-only' };
  if (RESERVED.has(chord)) return { ok: false, reason: 'reserved' };
  const other = Object.keys(bindings).find((a) => a !== action && bindings[a] === chord);
  if (other) return { ok: false, reason: 'conflict', with: other };
  return { ok: true };
}

export function matchAction(chord, bindings) {
  return Object.keys(bindings).find((a) => bindings[a] === chord) ?? null;
}

const GLYPHS = {
  ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: 'Space',
  BracketLeft: '[', BracketRight: ']', PageUp: 'PgUp', PageDown: 'PgDn', Comma: ',', Period: '.',
  Minus: '-', Equal: '=', Slash: '/', Backslash: '\\', Semicolon: ';', Quote: "'",
};

export function prettyChord(chord) {
  return chord
    .split('+')
    .map((p) => GLYPHS[p] ?? p.replace(/^Key/, '').replace(/^Digit/, ''))
    .join(' + ');
}

/** Saved bindings merged over defaults; unknown actions and invalid or duplicate chords are dropped. */
export function mergeBindings(saved = {}) {
  const out = { ...DEFAULT_BINDINGS };
  const seen = new Set();
  for (const a of ACTIONS) {
    const c = saved[a];
    if (typeof c === 'string' && !RESERVED.has(c) && !seen.has(c)) out[a] = c;
    seen.add(out[a]);
  }
  return out;
}
