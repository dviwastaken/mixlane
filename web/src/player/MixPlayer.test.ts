import { MixPlayer } from './MixPlayer'
import { snapshotMix } from './snapshot'
import type { Media } from '@/lib/types'

/** Minimal Web Audio stand-in: records gain values so the routing rules can be checked without a browser. */
class FakeNode {
  gain = { value: 1, setTargetAtTime(this: { value: number }, v: number) { this.value = v } }
  connect(n: FakeNode) { return n }
  disconnect() {}
  threshold = { value: 0 }; knee = { value: 0 }; ratio = { value: 0 }; attack = { value: 0 }; release = { value: 0 }
  fftSize = 0; smoothingTimeConstant = 0
  getFloatTimeDomainData(buf: Float32Array) { buf.fill(0); buf[3] = -0.4; buf[9] = 0.25 }
}
class FakeContext {
  currentTime = 0
  destination = new FakeNode()
  sources = 0
  createGain() { return new FakeNode() }
  createAnalyser() { return new FakeNode() }
  createDynamicsCompressor() { return new FakeNode() }
  createMediaElementSource() { this.sources++; return new FakeNode() }
  resume() { this.state = 'running'; return Promise.resolve() }
  suspend() { this.state = 'suspended'; return Promise.resolve() }
  state = 'running'
}

const media = (n: number): Media => ({
  path: 'C:/clip.mkv', duration: 6, size: 1, container: 'matroska', video: { codec: 'h264', width: 640, height: 360, fps: 30 },
  audio: Array.from({ length: n }, (_, i) => ({ index: i, codec: 'aac', channels: 2, lang: null, title: ['Game', 'Mic', 'Discord'][i] ?? null })),
})

let video: HTMLVideoElement
let player: MixPlayer

beforeEach(() => {
  vi.stubGlobal('AudioContext', FakeContext)
  vi.stubGlobal('Audio', class { preload = ''; src = ''; playbackRate = 1; currentTime = 0; paused = true
    addEventListener() {} removeAttribute() {} load() {} pause() {} play() { return Promise.resolve() } })
  video = document.createElement('video')
  vi.spyOn(video, 'load').mockImplementation(() => {})
  vi.spyOn(video, 'pause').mockImplementation(() => {})
  player = new MixPlayer(video)
})

afterEach(() => vi.unstubAllGlobals())

const loadMulti = (n = 3, extra: Partial<Parameters<MixPlayer['load']>[0]> = {}) =>
  player.load({ media: media(n), videoUrl: null, trackUrls: Array.from({ length: n }, (_, i) => `/cache/k/${i}.webm`), ...extra })

describe('MixPlayer mixing', () => {
  it('multi-track clips get one gain per track in multi mode', async () => {
    await loadMulti()
    expect(player.mode).toBe('multi')
    expect(player.trackCount).toBe(3)
    expect(player.effectiveVolumes()).toEqual([1, 1, 1])
  })

  it('a single track clip uses the video element sound', async () => {
    await player.load({ media: media(1), videoUrl: null, trackUrls: null })
    expect(player.mode).toBe('single')
    expect(video.muted).toBe(false)
    expect(player.trackCount).toBe(1)
  })

  it('volume, mute and solo change what is heard and the gain nodes', async () => {
    await loadMulti()
    player.setVolume(1, 1.4)
    expect(player.effectiveVolumes()).toEqual([1, 1.4, 1])
    player.setMuted(0, true)
    expect(player.effectiveVolumes()).toEqual([0, 1.4, 1])
    player.setSolo(2, true)
    expect(player.effectiveVolumes()).toEqual([0, 0, 1])
    expect(player.gains.map((g) => g.gain.value)).toEqual([0, 0, 1])
    player.setSolo(2, false)
    player.setMuted(0, false)
    expect(player.gains.map((g) => g.gain.value)).toEqual([1, 1.4, 1])
  })

  it('volume is clamped to 0..2', async () => {
    await loadMulti()
    player.setVolume(0, 9)
    player.setVolume(1, -3)
    expect(player.vols.slice(0, 2)).toEqual([2, 0])
  })

  it('restores a saved mix when a tab is loaded again', async () => {
    await loadMulti(3, { volumes: [0.5, 1, 1.5], muted: [false, true, false], solo: [false, false, false] })
    expect(player.effectiveVolumes()).toEqual([0.5, 0, 1.5])
  })

  it('snapshot keeps position, volumes, mute and solo for the tab', async () => {
    await loadMulti()
    player.setVolume(2, 0.25)
    player.setSolo(1, true)
    const snap = snapshotMix(player)
    expect(snap).toEqual({ position: 0, volumes: [1, 1, 0.25], muted: [false, false, false], solo: [false, true, false] })
    expect(snap.volumes).not.toBe(player.vols)
  })

  it('level reports the peak of the analyser window', async () => {
    await loadMulti()
    expect(player.level(0)).toBeCloseTo(0.4)
    expect(player.level(9)).toBe(0)
  })

  it('reuses one media element source for the video across clips', async () => {
    await player.load({ media: media(1), videoUrl: null, trackUrls: null })
    const ctx = player.ctx as unknown as FakeContext
    const before = ctx.sources
    await player.load({ media: media(1), videoUrl: null, trackUrls: null })
    expect(ctx.sources).toBe(before)
  })

  it('the audio engine sleeps a while after pausing and wakes on play', async () => {
    vi.useFakeTimers()
    try {
      await loadMulti()
      const ctx = player.ctx as unknown as FakeContext
      player.pause()
      vi.advanceTimersByTime(1000)
      expect(ctx.state).toBe('running') // the meters still fall
      vi.advanceTimersByTime(1000)
      expect(ctx.state).toBe('suspended')
      await player.play()
      expect(ctx.state).toBe('running')
      vi.advanceTimersByTime(5000)
      expect(ctx.state).toBe('running')
    } finally {
      vi.useRealTimers()
    }
  })

  it('on() subscribes and unsubscribes', async () => {
    const seen: string[] = []
    const off = player.on('rate', () => seen.push('rate'))
    player.setRate(2)
    off()
    player.setRate(1.5)
    expect(seen).toEqual(['rate'])
    expect(player.rate).toBe(1.5)
  })

  it('rate stays inside 0.25..3', () => {
    player.setRate(10)
    expect(player.rate).toBe(3)
    player.setRate(0)
    expect(player.rate).toBe(0.25)
  })
})

describe('MixPlayer mix event', () => {
  it('fires when volume, mute or solo change, so the mixer can follow', async () => {
    await loadMulti()
    let n = 0
    const off = player.on('mix', () => n++)
    player.setVolume(0, 1.2)
    player.setMuted(1, true)
    player.setSolo(2, true)
    off()
    player.setVolume(0, 1)
    expect(n).toBe(3)
  })
})
