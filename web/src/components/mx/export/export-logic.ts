/** Pure rules of the export dialog: defaults, validation, the request sent to the server, how a result reads. */
import { formatClock, parseTimeInput } from '@core/time.js'
import type { AudioStream, Encoder, ExportMode, ExportSettings } from '@/lib/types'
import { trackName, type KnownTracks } from '../mixer/fader-math'

export interface ExportForm {
  clipboardOnly: boolean
  path: string
  start: string
  end: string
  mode: ExportMode
  sizeMB: string
  encoder: Encoder
  audioKbps: string
  twoPass: boolean
  loudnorm: boolean
  dropMuted: boolean
  alsoClipboard: boolean
}

export const SIZE_PRESETS = [10, 25, 50, 100] as const

const sepOf = (p: string) => (p.includes('/') && !p.includes('\\') ? '/' : '\\')
export const dirOf = (p: string) => p.slice(0, Math.max(p.lastIndexOf('\\'), p.lastIndexOf('/')))
export const stemOf = (p: string) => (p.split(/[\\/]/).pop() ?? '').replace(/\.[^.]*$/, '')

/** `<folder>\<name>_MIXED.mp4` next to the source. */
export const defaultOutputPath = (src: string) => `${dirOf(src)}${sepOf(src)}${stemOf(src)}_MIXED.mp4`
export const defaultOutputName = (src: string) => `${stemOf(src)}_MIXED.mp4`

/** Seconds as a typed position: 75 -> "1:15", 75.4 -> "1:15.4". */
export function fmtPos(s: number): string {
  const whole = Math.floor(s)
  const tenths = Math.round((s - whole) * 10)
  return `${formatClock(whole)}${tenths ? `.${tenths}` : ''}`
}

export type TimeRead = { ok: true; value: number | null } | { ok: false }

/** Empty means "not set"; otherwise SS, MM:SS or HH:MM:SS. */
export function readTime(text: string): TimeRead {
  const v = text.trim()
  if (!v) return { ok: true, value: null }
  try {
    return { ok: true, value: parseTimeInput(v) }
  } catch {
    return { ok: false }
  }
}

export const twoPassAllowed = (mode: ExportMode, encoder: Encoder) => mode === 'size' && encoder === 'libx264'

export type FormError = 'err_time' | 'err_range' | 'err_sizeNumber' | 'err_pathMissing'

export type Checked =
  | { ok: true; start: number | null; end: number | null; sizeMB: number }
  | { ok: false; error: FormError }

export function checkForm(f: ExportForm): Checked {
  const s = readTime(f.start)
  const e = readTime(f.end)
  if (!s.ok || !e.ok) return { ok: false, error: 'err_time' }
  if (s.value != null && e.value != null && s.value >= e.value) return { ok: false, error: 'err_range' }
  const sizeMB = Number(f.sizeMB)
  if (f.mode === 'size' && !(sizeMB > 0)) return { ok: false, error: 'err_sizeNumber' }
  if (!f.clipboardOnly && !f.path.trim()) return { ok: false, error: 'err_pathMissing' }
  return { ok: true, start: s.value, end: e.value, sizeMB }
}

/** The options that are remembered between exports. */
export function settingsFrom(f: ExportForm, previous: ExportSettings): ExportSettings {
  const sizeMB = Number(f.sizeMB)
  return {
    mode: f.mode,
    targetMB: sizeMB > 0 ? sizeMB : previous.targetMB,
    encoder: f.encoder,
    audioKbps: Number(f.audioKbps) || 128,
    twoPass: f.twoPass && twoPassAllowed(f.mode, f.encoder),
    loudnorm: f.loudnorm,
    dropMuted: f.dropMuted,
    copyToClipboard: f.alsoClipboard,
  }
}

/** The form as it opens: remembered options, marks from the timeline, the encoder only if this machine has it. */
export function initialForm(o: { src: string; exportPath: string | null; markIn: number | null; markOut: number | null; settings: ExportSettings; encoders: string[] }): ExportForm {
  const { settings: x } = o
  return {
    clipboardOnly: false,
    path: o.exportPath ?? defaultOutputPath(o.src),
    start: o.markIn != null ? fmtPos(o.markIn) : '',
    end: o.markOut != null ? fmtPos(o.markOut) : '',
    mode: x.mode,
    sizeMB: String(x.targetMB),
    encoder: o.encoders.includes(x.encoder) ? x.encoder : 'libx264',
    audioKbps: String(x.audioKbps),
    twoPass: x.twoPass,
    loudnorm: x.loudnorm,
    dropMuted: x.dropMuted,
    alsoClipboard: x.copyToClipboard,
  }
}

export interface ExportRequest extends ExportSettings {
  path: string
  /** linear gain per track exactly as heard: muted and non-soloed tracks are 0 */
  volumes: number[]
  start: number | null
  end: number | null
  outputPath: string | null
}

export function buildRequest(src: string, f: ExportForm, checked: Extract<Checked, { ok: true }>, volumes: number[], previous: ExportSettings): ExportRequest {
  return {
    path: src,
    volumes,
    start: checked.start,
    end: checked.end,
    ...settingsFrom(f, previous),
    outputPath: f.clipboardOnly ? null : f.path.trim(),
  }
}

export interface ExportResult {
  output: string
  bytes: number
  targetBytes?: number
  clipboard?: boolean
  kept?: boolean
  notice?: { extChanged?: string; clipboardFailed?: boolean }
}

const MB = 1048576

export interface ResultSummary {
  mb: string
  targetMB: string | null
  copied: boolean
  extChanged: string | null
  clipboardFailed: boolean
}

export function summarize(r: ExportResult): ResultSummary {
  return {
    mb: (r.bytes / MB).toFixed(1),
    targetMB: r.targetBytes ? (r.targetBytes / MB).toFixed(0) : null,
    copied: !!r.clipboard,
    extChanged: r.notice?.extChanged ?? null,
    clipboardFailed: !!r.notice?.clipboardFailed,
  }
}

/** "Game 100%" style entries for the mix the export will reproduce. */
export function mixSummary(audio: AudioStream[], volumes: number[], trackLabel: string, known?: KnownTracks): { name: string; percent: number; index: number }[] {
  return audio.map((a, i) => ({ index: i, name: trackName(a, i, trackLabel, known), percent: Math.round((volumes[i] ?? 0) * 100) }))
}
