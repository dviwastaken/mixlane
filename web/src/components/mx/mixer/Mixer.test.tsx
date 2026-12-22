import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Mixer } from './Mixer'
import { useStore } from '@/store'
import { setLang } from '@/i18n'
import { player } from '@/player/instance'
import type { Media, Settings } from '@/lib/types'

const audio = [
  { index: 0, codec: 'aac', channels: 2, lang: null, title: 'Game' },
  { index: 1, codec: 'aac', channels: 2, lang: 'eng', title: null },
  { index: 2, codec: 'aac', channels: 2, lang: null, title: null },
]
const media = { path: 'a', duration: 6, size: 1, container: null, video: null, audio } as Media

const view = (o: 'vertical' | 'horizontal' = 'vertical') => render(<TooltipProvider><Mixer orientation={o} /></TooltipProvider>)

let frames: FrameRequestCallback[]
// one reading of the meters, then the wait before the next one
const runFrame = () => act(() => { const f = frames.splice(0); f.forEach((cb) => cb(0)); if (vi.isFakeTimers()) vi.advanceTimersByTime(40) })

beforeEach(() => {
  setLang('en')
  useStore.setState(useStore.getInitialState(), true)
  useStore.setState({ settings: { steps: { volume: 5, rating: 1, progress: 5 }, wheelOnSliders: true } as Settings })
  const id = useStore.getState().addTab('C:/a.mkv')
  useStore.getState().openInTab(id, 'C:/a.mkv', media)
  player.vols = [1, 1, 1]; player.muted = [false, false, false]; player.solo = [false, false, false]
  frames = []
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
  vi.stubGlobal('cancelAnimationFrame', () => {})
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('strips', () => {
  it('one strip per audio track, named by title, language or number', () => {
    view()
    const strips = document.querySelectorAll('.strip')
    expect([...strips].map((s) => s.querySelector('.tag')!.textContent)).toEqual(['Game', 'ENG', 'Track 3'])
    expect(screen.getAllByRole('slider').map((s) => s.getAttribute('aria-label'))).toEqual(['Game', 'ENG', 'Track 3'])
  })

  it('renders nothing for a clip without audio and when no clip is open', () => {
    useStore.getState().patchTab(useStore.getState().activeId!, { media: { ...media, audio: [] } })
    expect(view().container).toBeEmptyDOMElement()
  })

  it('shows each fader at its volume', () => {
    player.vols = [1, 1.42, 0]
    view()
    expect(screen.getAllByRole('slider').map((s) => s.getAttribute('aria-valuenow'))).toEqual(['100', '142', '0'])
    expect([...document.querySelectorAll('.val')].map((v) => v.textContent)).toEqual(['100', '142', '0'])
  })

  it('arrow keys move a fader by the volume step; double click returns to 100', () => {
    const set = vi.spyOn(player, 'setVolume')
    view()
    const game = screen.getByRole('slider', { name: 'Game' })
    fireEvent.keyDown(game, { key: 'ArrowUp' })
    expect(set).toHaveBeenLastCalledWith(0, 1.05)
    fireEvent.keyDown(game, { key: 'End' })
    expect(set).toHaveBeenLastCalledWith(0, 2)
    fireEvent.doubleClick(game)
    expect(set).toHaveBeenLastCalledWith(0, 1)
  })

  it('dragging a vertical fader sets the volume from the pointer position', () => {
    const set = vi.spyOn(player, 'setVolume')
    view()
    const fader = screen.getByRole('slider', { name: 'Game' })
    fader.getBoundingClientRect = () => ({ left: 0, top: 0, width: 40, height: 162, right: 40, bottom: 162, x: 0, y: 0, toJSON() {} })
    fireEvent.pointerDown(fader, { clientX: 20, clientY: 6, pointerId: 1 })
    expect(set).toHaveBeenLastCalledWith(0, 2)
    fireEvent.pointerMove(fader, { clientX: 20, clientY: 81, pointerId: 1 })
    expect(set).toHaveBeenLastCalledWith(0, 1)
    fireEvent.pointerUp(fader, { pointerId: 1 })
    fireEvent.pointerMove(fader, { clientX: 20, clientY: 156, pointerId: 1 })
    expect(set).toHaveBeenCalledTimes(2) // released: moving no longer drags
  })

  it('mute and solo buttons drive the player and show their state', () => {
    view()
    const second = document.querySelectorAll('.strip')[1] as HTMLElement
    fireEvent.click(within(second).getByRole('button', { name: 'Mute' }))
    expect(player.muted).toEqual([false, true, false])
    expect(within(second).getByRole('button', { name: 'Mute' })).toHaveAttribute('aria-pressed', 'true')
    expect(second).toHaveClass('dim') // silent
    fireEvent.click(within(second).getByRole('button', { name: 'Mute' }))
    fireEvent.click(within(second).getByRole('button', { name: 'Solo' }))
    expect(player.solo).toEqual([false, true, false])
    const first = document.querySelectorAll('.strip')[0]
    expect(first).toHaveClass('dim') // not soloed while another is
    expect(second).not.toHaveClass('dim')
  })

  it('the wheel nudges a fader by the volume step, unless the setting is off', () => {
    const set = vi.spyOn(player, 'setVolume')
    view()
    const game = screen.getByRole('slider', { name: 'Game' })
    fireEvent.wheel(game, { deltaY: -100 })
    expect(set).toHaveBeenLastCalledWith(0, 1.05)
    fireEvent.wheel(game, { deltaY: 100 })
    expect(set).toHaveBeenLastCalledWith(0, 1) // 105 - 5: the fader really moved up first
    set.mockClear()
    useStore.setState({ settings: { steps: { volume: 5, rating: 1, progress: 5 }, wheelOnSliders: false } as Settings })
    fireEvent.wheel(game, { deltaY: -100 })
    expect(set).not.toHaveBeenCalled()
  })

  it('a horizontal mixer has no scale ticks', () => {
    view('horizontal')
    expect(document.querySelector('.scale')).toBeNull()
    expect(screen.getAllByRole('slider')[0]).toHaveAttribute('aria-orientation', 'horizontal')
  })
})

describe('level ladders', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }) })
  afterEach(() => { vi.useRealTimers() })
  const lit = (i: number) => [...document.querySelectorAll('.ladder')[i].children].map((c) => c.className)

  it('light up from the analyser peak, amber from 14 and red from 17', () => {
    vi.spyOn(player, 'level').mockImplementation((i) => (i === 0 ? 1 : 0))
    view()
    for (let n = 0; n < 12; n++) runFrame() // attack eases in
    const l = lit(0)
    expect(l.filter(Boolean)).toHaveLength(20)
    expect(l[0]).toBe('on')
    expect(l[13]).toBe('on')
    expect(l[14]).toBe('on a')
    expect(l[16]).toBe('on a')
    expect(l[17]).toBe('on r')
    expect(lit(1).filter(Boolean)).toHaveLength(0)
  })

  it('fall back to dark after the signal stops, and the loop then rests', () => {
    let peak = 1
    vi.spyOn(player, 'level').mockImplementation(() => peak)
    view()
    for (let n = 0; n < 12; n++) runFrame()
    expect(lit(0).filter(Boolean).length).toBeGreaterThan(15)
    peak = 0
    for (let n = 0; n < 80 && frames.length; n++) runFrame()
    expect(lit(0).filter(Boolean)).toHaveLength(0)
    expect(frames).toHaveLength(0) // not playing and nothing lit: no more animation frames
  })

  it('a muted track goes dark while the others keep their level (the analyser sits after the gain)', () => {
    const peaks = [0.5, 0.5, 0.5]
    vi.spyOn(player, 'level').mockImplementation((i) => peaks[i])
    view()
    for (let n = 0; n < 12; n++) runFrame()
    expect(lit(1).filter(Boolean)).toHaveLength(lit(0).filter(Boolean).length)
    peaks[1] = 0
    for (let n = 0; n < 80; n++) runFrame()
    expect(lit(1).filter(Boolean)).toHaveLength(0)
    expect(lit(0).filter(Boolean).length).toBeGreaterThan(15)
    expect(lit(2).filter(Boolean).length).toBeGreaterThan(15)
  })

  it('reduced motion lights the ladder at once', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    vi.spyOn(player, 'level').mockReturnValue(0.5)
    view()
    runFrame()
    expect(lit(0).filter(Boolean)).toHaveLength(17) // -6.02 dB on the -48..0 dB scale: 87.4 % of 20 segments
  })

  it('reads the meters about 30 times a second, not once per screen refresh', () => {
    const level = vi.spyOn(player, 'level').mockReturnValue(0.5)
    view()
    act(() => frames.splice(0).forEach((cb) => cb(0)))
    expect(level).toHaveBeenCalledTimes(3)
    act(() => { vi.advanceTimersByTime(10) })
    expect(frames).toHaveLength(0)
    act(() => { vi.advanceTimersByTime(20) })
    expect(frames).toHaveLength(1)
  })

  it('stop animating when the mixer goes away', () => {
    vi.spyOn(player, 'level').mockReturnValue(0.3)
    const { unmount } = view()
    runFrame()
    unmount()
    expect(() => runFrame()).not.toThrow()
  })
})
