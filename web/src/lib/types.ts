/** Shapes the server returns (src/server). Kept in one place so the UI never guesses. */

export interface AudioStream {
  index: number
  codec: string
  channels: number
  lang: string | null
  title: string | null
}

export interface Media {
  path: string
  duration: number
  size: number
  container: string | null
  video: { codec: string; width: number; height: number; fps: number } | null
  audio: AudioStream[]
}

export type AutoplayMode = 'off' | 'forward' | 'backward'
export type Language = 'auto' | 'en' | 'tr'
export type ExportMode = 'size' | 'quality' | 'copy'
export type Encoder = 'libx264' | 'h264_nvenc' | 'h264_qsv' | 'h264_amf'

export interface ExportSettings {
  mode: ExportMode
  targetMB: number
  encoder: Encoder
  audioKbps: number
  twoPass: boolean
  loudnorm: boolean
  dropMuted: boolean
  copyToClipboard: boolean
}

export interface Settings {
  language: Language
  roots: string[]
  bindings: Record<string, string>
  autoplay: AutoplayMode
  steps: { volume: number; rating: number; progress: number }
  wheelOnSliders: boolean
  recent: string[]
  export: ExportSettings
}

export interface Ffmpeg {
  available: boolean
  version: string | null
  encoders: string[]
}

export interface AppState {
  version: string
  platform: string
  settings: Settings
  ffmpeg: Ffmpeg
}

export interface Clip {
  path: string
  name: string
  root: string
  folder: string
  size: number
  mtimeMs: number
  rating: number
}

export interface Library {
  roots: string[]
  clips: Clip[]
}

export type JobStatus = 'running' | 'done' | 'error' | 'cancelled'

export interface JobError {
  code: string
  message: string
  detail: unknown
}

export interface Job<R = unknown> {
  id: string
  kind: string
  key?: string
  status: JobStatus
  progress: number
  message: string
  result: R | null
  error: JobError | null
  startedAt: number
}

export interface TracksResult {
  key: string
  tracks: { file: string }[]
}

export interface ProxyResult {
  key: string
  file: string
}
