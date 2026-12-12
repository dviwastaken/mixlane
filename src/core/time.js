/** Parse "SS", "SS.ms", "MM:SS" or "HH:MM:SS" (comma or dot decimals) into seconds. */
export function parseTimeInput(input) {
  const s = String(input ?? '').trim().replace(',', '.');
  if (!s) throw new Error('Time input is empty');
  const parts = s.split(':');
  if (parts.length > 3 || parts.some((p) => !/^\d+(\.\d+)?$/.test(p))) {
    throw new Error('Invalid time format. Use SS, MM:SS, or HH:MM:SS.');
  }
  const nums = parts.map(Number);
  if (nums.length > 1 && nums.slice(1).some((n) => n >= 60)) {
    throw new Error('Invalid time format. Use SS, MM:SS, or HH:MM:SS.');
  }
  return nums.reduce((acc, n) => acc * 60 + n, 0);
}

/** 75 -> "1:15", 3725 -> "1:02:05". */
export function formatClock(sec) {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const t = Math.floor(sec);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** Seconds with at most 3 decimals, no trailing zeros, invariant dot. */
export function fmtSeconds(sec) {
  return String(Number(sec.toFixed(3)));
}
