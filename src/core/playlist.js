export const AUTOPLAY_MODES = ['off', 'forward', 'backward'];

export function cycleAutoplay(mode) {
  return AUTOPLAY_MODES[(AUTOPLAY_MODES.indexOf(mode) + 1) % AUTOPLAY_MODES.length];
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** clips: { path, name, mtimeMs, rating }. Returns a new array. `dir` is 1 or -1. */
export function sortClips(clips, key = 'name', dir = 1) {
  const cmp = {
    name: (a, b) => collator.compare(a.name, b.name),
    chrono: (a, b) => a.mtimeMs - b.mtimeMs,
    rating: (a, b) => (a.rating ?? 0) - (b.rating ?? 0),
  }[key] ?? ((a, b) => 0);
  // Stable tie-break on name so the list never jumps around.
  return [...clips].sort((a, b) => dir * cmp(a, b) || collator.compare(a.name, b.name));
}

export function filterClips(clips, { text = '', minRating = 0 } = {}) {
  const q = text.trim().toLowerCase();
  return clips.filter(
    (c) => (!q || c.path.toLowerCase().includes(q)) && (c.rating ?? 0) >= minRating,
  );
}

/** Neighbour of `currentPath` in `list`; null at either end (no wrap-around). */
export function neighbour(list, currentPath, direction) {
  const i = list.findIndex((c) => c.path === currentPath);
  if (i < 0) return null;
  const j = direction === 'backward' ? i - 1 : i + 1;
  return list[j] ?? null;
}

/** What to play when a clip ends, given the autoplay mode. */
export function nextAfterEnd(list, currentPath, mode) {
  return mode === 'off' ? null : neighbour(list, currentPath, mode);
}
