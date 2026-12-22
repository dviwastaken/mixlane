/**
 * Multi-track player. The <video> element is the clock and shows the picture;
 * every audio track is its own <audio> element routed through a Web Audio gain,
 * so each one has an independent volume (0..2) and the sum goes through a limiter.
 * A clip with a single audio track just uses the video element's own sound.
 *
 * Ported from the first UI without changing its behaviour.
 */
import type { Media } from '@/lib/types'
import { clampVolume, effectiveVolumes } from './mix'

const SYNC_MS = 200
const DRIFT_S = 0.15
/** After this long without playing the audio engine sleeps; the meters have fallen to zero by then. */
const SLEEP_MS = 1500
/** Samples per meter reading: 43 ms at 48 kHz, more than the time between two readings, so no peak is missed. */
const METER_SAMPLES = 2048

export type PlayerMode = 'none' | 'single' | 'multi'
export type PlayerEventType = 'time' | 'state' | 'rate' | 'mix' | 'loaded' | 'videoerror' | 'trackerror' | 'ended'

export interface LoadOptions {
  media: Media
  /** null = audio only */
  videoUrl: string | null
  /** one url per extracted audio stream, or null to use the video element's own sound */
  trackUrls: string[] | null
  volumes?: number[]
  muted?: boolean[]
  solo?: boolean[]
}

export class MixPlayer extends EventTarget {
  video: HTMLVideoElement
  ctx: AudioContext | null = null
  audios: HTMLAudioElement[] = []
  gains: GainNode[] = []
  analysers: AnalyserNode[] = []
  vols: number[] = []
  muted: boolean[] = []
  solo: boolean[] = []
  rate = 1
  mode: PlayerMode = 'none'
  videoOk = true
  hasVideo = false
  playing = false
  mediaDuration = 0
  timer: ReturnType<typeof setInterval> | null = null
  vSrc: MediaElementAudioSourceNode | null = null
  master: GainNode | null = null
  #buf = new Float32Array(METER_SAMPLES)
  #sleep: ReturnType<typeof setTimeout> | undefined

  constructor(video: HTMLVideoElement) {
    super()
    this.video = video
    const v = video
    v.addEventListener('timeupdate', () => this.#emit('time'))
    v.addEventListener('ended', () => this.#ended())
    v.addEventListener('waiting', () => this.audios.forEach((a) => a.pause()))
    v.addEventListener('playing', () => this.playing && this.#resumeAudios())
    v.addEventListener('error', () => {
      if (!v.getAttribute('src')) return
      this.videoOk = false
      this.#emit('videoerror')
    })
  }

  /** Subscribe to a player event; returns the unsubscribe function. */
  on(type: PlayerEventType, fn: (e: CustomEvent) => void): () => void {
    this.addEventListener(type, fn as EventListener)
    return () => this.removeEventListener(type, fn as EventListener)
  }

  #emit(type: PlayerEventType, detail?: unknown) {
    this.dispatchEvent(new CustomEvent(type, { detail }))
  }

  #ensureCtx(): AudioContext {
    if (this.ctx) return this.ctx
    const ctx = (this.ctx = new AudioContext())
    this.master = ctx.createGain()
    const lim = ctx.createDynamicsCompressor()
    lim.threshold.value = -3
    lim.knee.value = 0
    lim.ratio.value = 20
    lim.attack.value = 0.003
    lim.release.value = 0.1
    this.master.connect(lim).connect(ctx.destination)
    // createMediaElementSource works once per element: keep the node for the player's whole life.
    this.vSrc = ctx.createMediaElementSource(this.video)
    return ctx
  }

  get time(): number {
    if (this.videoOk && this.hasVideo) return this.video.currentTime || 0
    return this.audios[0]?.currentTime ?? 0
  }

  get duration(): number {
    return this.mediaDuration || this.video.duration || 0
  }

  get trackCount(): number {
    return this.gains.length
  }

  get paused(): boolean {
    return !this.playing
  }

  #clearGraph() {
    this.pause()
    for (const a of this.audios) {
      a.removeAttribute('src')
      a.load()
    }
    this.audios = []
    try {
      this.vSrc?.disconnect()
    } catch {
      /* not connected */
    }
    for (const n of [...this.gains, ...this.analysers]) n.disconnect()
    this.gains = []
    this.analysers = []
  }

  async load({ media, videoUrl, trackUrls, volumes, muted, solo }: LoadOptions): Promise<void> {
    this.#clearGraph()
    const ctx = this.#ensureCtx()
    const n = media.audio.length
    this.mediaDuration = media.duration
    this.hasVideo = !!videoUrl
    this.videoOk = !!videoUrl
    this.vols = Array.from({ length: n }, (_, i) => volumes?.[i] ?? 1)
    this.muted = Array.from({ length: n }, (_, i) => !!muted?.[i])
    this.solo = Array.from({ length: n }, (_, i) => !!solo?.[i])

    const wire = (source: AudioNode, i: number) => {
      const g = ctx.createGain()
      const an = ctx.createAnalyser()
      an.fftSize = METER_SAMPLES
      an.smoothingTimeConstant = 0.6
      source.connect(g).connect(an).connect(this.master!)
      this.gains[i] = g
      this.analysers[i] = an
    }

    if (trackUrls) {
      this.mode = 'multi'
      this.video.muted = true
      trackUrls.forEach((url, i) => {
        const a = new Audio()
        a.preload = 'auto'
        a.src = url
        a.playbackRate = this.rate
        a.addEventListener('error', () => this.#emit('trackerror', i))
        if (i === 0 && !videoUrl) a.addEventListener('ended', () => this.#ended())
        wire(ctx.createMediaElementSource(a), i)
        this.audios.push(a)
      })
    } else {
      this.mode = 'single'
      this.video.muted = false
      if (n > 0) wire(this.vSrc!, 0)
    }
    this.#applyGains(true)

    if (videoUrl) {
      this.video.src = videoUrl
      this.video.playbackRate = this.rate
      this.video.load()
      await new Promise<void>((resolve) => {
        const done = () => {
          cleanup()
          resolve()
        }
        const cleanup = () => ['loadeddata', 'error'].forEach((ev) => this.video.removeEventListener(ev, done))
        ;['loadeddata', 'error'].forEach((ev) => this.video.addEventListener(ev, done, { once: true }))
      })
    } else {
      this.video.removeAttribute('src')
      this.video.load()
    }
    this.#emit('loaded')
  }

  unload() {
    this.#clearGraph()
    this.video.removeAttribute('src')
    this.video.load()
    this.mode = 'none'
    this.hasVideo = false
    this.mediaDuration = 0
  }

  /** Linear gain per track as currently heard (what an export should reproduce). */
  effectiveVolumes(): number[] {
    return effectiveVolumes(this.vols, this.muted, this.solo)
  }

  #applyGains(immediate = false) {
    if (!this.ctx) return
    const eff = this.effectiveVolumes()
    this.gains.forEach((g, i) => {
      if (immediate) g.gain.value = eff[i]
      else g.gain.setTargetAtTime(eff[i], this.ctx!.currentTime, 0.012)
    })
  }

  setVolume(i: number, v: number) {
    this.vols[i] = clampVolume(v)
    this.#applyGains()
    this.#emit('mix')
  }

  setMuted(i: number, on: boolean) {
    this.muted[i] = on
    this.#applyGains()
    this.#emit('mix')
  }

  setSolo(i: number, on: boolean) {
    this.solo[i] = on
    this.#applyGains()
    this.#emit('mix')
  }

  /** 0..1 peak level of a track, for the meters. */
  level(i: number): number {
    const an = this.analysers[i]
    if (!an) return 0
    const buf = this.#buf
    an.getFloatTimeDomainData(buf)
    let peak = 0
    for (let k = 0; k < buf.length; k++) peak = Math.max(peak, Math.abs(buf[k]))
    return Math.min(1, peak)
  }

  setRate(r: number) {
    this.rate = Math.max(0.25, Math.min(3, r))
    this.video.playbackRate = this.rate
    this.audios.forEach((a) => (a.playbackRate = this.rate))
    this.#emit('rate')
  }

  async play(): Promise<void> {
    if (this.mode === 'none') return
    clearTimeout(this.#sleep)
    await this.ctx!.resume()
    this.playing = true
    if (this.videoOk && this.hasVideo) {
      try {
        await this.video.play()
      } catch (e) {
        if ((e as Error).name !== 'AbortError') {
          this.playing = false
          this.#emit('videoerror')
          return
        }
      }
    }
    this.#resumeAudios()
    if (this.timer) clearInterval(this.timer)
    this.timer = setInterval(() => this.#sync(), SYNC_MS)
    this.#emit('state')
  }

  pause() {
    this.playing = false
    if (this.timer) clearInterval(this.timer)
    this.video.pause()
    this.audios.forEach((a) => a.pause())
    this.#rest()
    this.#emit('state')
  }

  /** An idle audio context keeps mixing silence: suspend it until the next play(). */
  #rest() {
    clearTimeout(this.#sleep)
    this.#sleep = setTimeout(() => {
      if (!this.playing) void this.ctx?.suspend()
    }, SLEEP_MS)
  }

  toggle(): Promise<void> | void {
    return this.playing ? this.pause() : this.play()
  }

  #resumeAudios() {
    const t = this.time
    for (const a of this.audios) {
      if (this.hasVideo && this.videoOk) a.currentTime = t
      a.playbackRate = this.rate
      a.play().catch(() => {})
    }
  }

  #sync() {
    if (!this.playing) return
    const master = this.videoOk && this.hasVideo ? this.video : this.audios[0]
    if (!master) return
    const t = master.currentTime
    for (const a of this.audios) {
      if (a === master) continue
      if (Math.abs(a.currentTime - t) > DRIFT_S) a.currentTime = t
      if (a.paused && !master.paused) a.play().catch(() => {})
    }
    if (!this.hasVideo || !this.videoOk) this.#emit('time')
  }

  seek(t: number) {
    const dur = this.duration
    t = Math.max(0, dur ? Math.min(dur, t) : t)
    if (this.hasVideo && this.videoOk) this.video.currentTime = t
    this.audios.forEach((a) => (a.currentTime = t))
    this.#emit('time')
  }

  #ended() {
    this.audios.forEach((a) => a.pause())
    if (this.timer) clearInterval(this.timer)
    this.playing = false
    this.#rest()
    this.#emit('state')
    this.#emit('ended')
  }
}
