import { useStore, initialView } from './index'
import type { AppState, Library, Media } from '@/lib/types'

const state: AppState = {
  version: '1.2.3', platform: 'win32', ffmpeg: { available: true, version: '7', encoders: ['libx264'] },
  settings: { language: 'auto', roots: ['C:/Clips'], bindings: {}, autoplay: 'off', steps: { volume: 5, rating: 1, progress: 5 }, wheelOnSliders: true, recent: [],
    export: { mode: 'size', targetMB: 25, encoder: 'libx264', audioKbps: 128, twoPass: false, loudnorm: false, dropMuted: true, copyToClipboard: false } },
}
const lib: Library = { roots: ['C:/Clips', 'D:/OBS'], clips: [{ path: 'C:/Clips/a.mp4', name: 'a.mp4', root: 'C:/Clips', folder: '', size: 1, mtimeMs: 1, rating: 4 }] }
const media = { path: 'C:/Clips/a.mp4', duration: 6, size: 1, container: null, video: null, audio: [] } as Media

let calls: { method: string; url: string; body?: unknown }[]
beforeEach(() => {
  calls = []
  document.head.innerHTML = '<meta name="mixlane-token" content="tok">'
  useStore.setState(useStore.getInitialState(), true)
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ method: init.method ?? 'GET', url, body: init.body && JSON.parse(init.body as string) })
    const json = url === '/api/state' ? state : url === '/api/library' ? lib : { ...state.settings, ...(init.body ? JSON.parse(init.body as string) : {}) }
    return { ok: true, json: async () => json }
  }))
})
afterEach(() => vi.unstubAllGlobals())

describe('store: app and library', () => {
  it('loads settings and ffmpeg from /api/state', async () => {
    await useStore.getState().loadState()
    const s = useStore.getState()
    expect(s.ready && s.version).toBe('1.2.3')
    expect(s.settings?.roots).toEqual(['C:/Clips'])
    expect(calls[0]).toMatchObject({ method: 'GET', url: '/api/state' })
  })

  it('saveSettings PUTs the patch and keeps the server answer', async () => {
    await useStore.getState().loadState()
    await useStore.getState().saveSettings({ autoplay: 'forward' })
    expect(calls.at(-1)).toMatchObject({ method: 'PUT', url: '/api/settings', body: { autoplay: 'forward' } })
    expect(useStore.getState().settings?.autoplay).toBe('forward')
  })

  it('refreshLibrary stores clips and the current roots', async () => {
    await useStore.getState().loadState()
    await useStore.getState().refreshLibrary()
    expect(useStore.getState().clips).toHaveLength(1)
    expect(useStore.getState().settings?.roots).toEqual(['C:/Clips', 'D:/OBS'])
  })

  it('setView merges into the library view', () => {
    useStore.getState().setView({ sort: 'rating', dir: -1 })
    expect(useStore.getState().view).toEqual({ ...initialView, sort: 'rating', dir: -1 })
  })
})

describe('store: tabs', () => {
  it('adding a tab activates it; ids never repeat', () => {
    const a = useStore.getState().addTab()
    const b = useStore.getState().addTab('C:/Clips/a.mp4')
    expect([a, b]).toEqual([1, 2])
    expect(useStore.getState().activeId).toBe(2)
    expect(useStore.getState().tabs[1].name).toBe('a.mp4')
    useStore.getState().closeTab(2)
    expect(useStore.getState().addTab()).toBe(3)
  })

  it('closing the active tab returns and activates its neighbour', () => {
    const s = useStore.getState()
    s.addTab(); s.addTab(); s.addTab()
    s.activate(2)
    expect(useStore.getState().closeTab(2)).toBe(3)
    expect(useStore.getState().activeId).toBe(3)
    expect(useStore.getState().closeTab(3)).toBe(1)
    expect(useStore.getState().closeTab(1)).toBeNull()
  })

  it('moveTab reorders, activate ignores unknown ids', () => {
    const s = useStore.getState()
    s.addTab(); s.addTab(); s.addTab()
    s.moveTab(3, 1)
    expect(useStore.getState().tabs.map((t) => t.id)).toEqual([3, 1, 2])
    s.activate(99)
    expect(useStore.getState().activeId).toBe(3)
  })

  it('opening a clip in a tab takes its rating from the library', async () => {
    await useStore.getState().loadState()
    await useStore.getState().refreshLibrary()
    const id = useStore.getState().addTab()
    useStore.getState().openInTab(id, 'C:/Clips/a.mp4', media)
    expect(useStore.getState().tabs[0]).toMatchObject({ name: 'a.mp4', rating: 4, media })
  })

  it('rating a clip updates the library row and every tab showing it', async () => {
    await useStore.getState().loadState()
    await useStore.getState().refreshLibrary()
    const id = useStore.getState().addTab('C:/Clips/a.mp4')
    useStore.getState().setClipRating('C:/Clips/a.mp4', 9)
    expect(useStore.getState().clips[0].rating).toBe(9)
    expect(useStore.getState().tabs.find((t) => t.id === id)?.rating).toBe(9)
  })

  it('patchTab keeps per-tab mix state apart', () => {
    const s = useStore.getState()
    const a = s.addTab(); const b = s.addTab()
    s.patchTab(a, { volumes: [0.5], muted: [true], position: 4 })
    expect(useStore.getState().tabs.find((t) => t.id === b)).toMatchObject({ volumes: [], position: 0 })
    expect(useStore.getState().tabs.find((t) => t.id === a)).toMatchObject({ volumes: [0.5], muted: [true], position: 4 })
  })
})
