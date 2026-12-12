export const VIDEO_EXTS = ['.mp4', '.m4v', '.mkv', '.avi', '.wmv', '.mov', '.webm', '.mpg', '.mpeg', '.ts', '.m2ts'];

/** Containers we can write with h264/aac. Anything else falls back to .mp4. */
export const EXPORT_EXTS = ['.mp4', '.m4v', '.mkv', '.mov', '.ts', '.m2ts'];

export function extOf(p) {
  const i = Math.max(p.lastIndexOf('.'), -1);
  const sep = Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\'));
  return i > sep ? p.slice(i).toLowerCase() : '';
}

export function isVideoFile(p) {
  return VIDEO_EXTS.includes(extOf(p));
}

/** Pick the output extension. `changed` tells the UI to say so instead of doing it silently. */
export function outputExtension(path) {
  const ext = extOf(path);
  return EXPORT_EXTS.includes(ext) ? { ext, changed: false } : { ext: '.mp4', changed: true };
}

export function withExtension(path, ext) {
  const cur = extOf(path);
  return cur ? path.slice(0, -cur.length) + ext : path + ext;
}
