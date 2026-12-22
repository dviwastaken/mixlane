import { toast } from 'sonner'
import { player } from '@/player/instance'
import { useStore } from '@/store'
import { useUi } from '@/store/ui'
import { setLang } from '@/i18n'
import type { Clip, Media } from '@/lib/types'
import { activate, addRoot, bindNativeFiles, closeTab, deleteClip, loadInitial, newEmptyTab, openExport, openPath, removeRoot, revealClip, setRating, step } from './controller'

vi.mock('sonner', () => ({ toast: vi.fn() }))

const media = (path: string, audio: number): Media => ({
  path, duration: 6, size: 10, container: 'matroska', video: { codec: 'h264', width: 640, height: 360, fps: 30 },
  audio: Array.from({ length: audio }, (_, i) => ({ index: i, codec: 'aac', channels: 2, lang: null, title: `T${i}` })),
})

type Handler = (body: Record<string, unknown>) => unknown
let routes: Record<string, Handler>
let calls: string[]

const ok = (json: unknown) => ({ ok: true, status: 200, json: async () => json })
const err = (status: number, code: string) => ({ ok: false, status, json: async () => ({ error: { code, message: code } }) })

beforeEach(() => {
  setLang('en')
  document.head.innerHTML = '<meta name="mixlane-token" content="tok">'
  useStore.setState(useStore.getInitialState(), true)
  useUi.setState(useUi.getInitialState(), true)
  vi.clearAllMocks()
  calls = []
  routes = {
    'POST /api/open': (b) => media(String(b.path), 3),
    'POST /api/tracks': () => ({ jobId: 'j1' }),
    'GET /api/job/j1': () => ({ id: 'j1', kind: 'tracks', status: 'done', progress: 1, message: '', error: null, startedAt: 0, result: { key: '0123456789abcdef', tracks: [{ file: '0.webm' }, { file: '1.webm' }, { file: '2.webm' }] } }),
    'GET /api/state': () => ({ version: '1', platform: 'win32', settings: { autoplay: 'off', recent: [], roots: [], steps: { volume: 5, rating: 1, progress: 5 } }, ffmpeg: { available: true, version: '7', encoders: [] } }),
    'POST /api/rating': (b) => ({ rating: b.rating }),
  }
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${url}`
    calls.push(key)
    const h = routes[key]
    if (!h) return err(404, 'not-found')
    const out = h(init.body ? JSON.parse(init.body as string) : {})
    return out && typeof out === 'object' && 'ok' in out && 'json' in out ? out : ok(out)
  }))
  vi.spyOn(player, 'load').mockResolvedValue()
  vi.spyOn(player, 'unload').mockImplementation(() => {})
  vi.spyOn(player, 'seek').mockImplementation(() => {})
  vi.spyOn(player, 'setRate').mockImplementation(() => {})
  vi.spyOn(player, 'play').mockResolvedValue()
  vi.spyOn(player, 'time', 'get').mockReturnValue(0)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const tabs = () => useStore.getState().tabs
const loadArg = () => vi.mocked(player.load).mock.calls.at(-1)![0]

describe('opening the export', () => {
  it('waits for the encoders the first time, and only then', async () => {
    let answer!: (f: unknown) => void
    const slow = new Promise((r) => (answer = r))
    routes['GET /api/ffmpeg'] = () => ({ ok: true, status: 200, json: () => slow })
    const first = openExport()
    expect(useUi.getState().exportOpen).toBe(false)
    answer({ available: true, version: '7', encoders: ['libx264', 'h264_nvenc'] })
    await first
    expect(useUi.getState().exportOpen).toBe(true)
    expect(useStore.getState().ffmpeg.encoders).toContain('h264_nvenc')
    useUi.setState({ exportOpen: false })
    void openExport()
    expect(useUi.getState().exportOpen).toBe(true)
    expect(calls.filter((c) => c === 'GET /api/ffmpeg')).toHaveLength(1)
  })

  it('opens even when they cannot be read', async () => {
    await openExport()
    expect(useUi.getState().exportOpen).toBe(true)
  })
})

describe('opening a clip', () => {
  it('a multi-track clip gets its tracks extracted, then loads with one url per track', async () => {
    await openPath('C:/clips/a.mkv')
    expect(calls).toContain('POST /api/tracks')
    expect(loadArg().trackUrls).toEqual([0, 1, 2].map((i) => `/cache/0123456789abcdef/${i}.webm?t=tok`))
    expect(loadArg().videoUrl).toBe('/media?path=C%3A%2Fclips%2Fa.mkv&t=tok')
    expect(tabs()).toHaveLength(1)
    expect(tabs()[0]).toMatchObject({ name: 'a.mkv', path: 'C:/clips/a.mkv' })
    expect(useUi.getState().busy).toBeNull()
  })

  it('a single-track clip plays on the video element: no extraction', async () => {
    routes['POST /api/open'] = (b) => media(String(b.path), 1)
    await openPath('C:/clips/solo.mp4')
    expect(calls).not.toContain('POST /api/tracks')
    expect(loadArg().trackUrls).toBeNull()
  })

  it('opening in the active tab replaces it; newTab adds one', async () => {
    await openPath('C:/clips/a.mkv')
    await openPath('C:/clips/b.mkv')
    expect(tabs().map((t) => t.name)).toEqual(['b.mkv'])
    await openPath('C:/clips/c.mkv', { newTab: true })
    expect(tabs().map((t) => t.name)).toEqual(['b.mkv', 'c.mkv'])
    expect(useStore.getState().activeId).toBe(tabs()[1].id)
  })

  it('without ffmpeg a multi-track clip cannot be prepared: say why, stay usable', async () => {
    useStore.setState({ ffmpeg: { available: false, version: null, encoders: [] } })
    await openPath('C:/clips/a.mkv')
    expect(toast).toHaveBeenCalledWith('ffmpeg not found.')
    expect(player.load).not.toHaveBeenCalled()
    expect(useUi.getState().busy).toBeNull()
  })

  it('a refused file shows the error and leaves no empty tab behind', async () => {
    routes['POST /api/open'] = () => err(403, 'path-not-allowed')
    await openPath('C:/secret.mkv')
    expect(toast).toHaveBeenCalledWith('Something went wrong.')
    expect(tabs()).toHaveLength(0)
  })

  it('a failed extraction is reported with its own message', async () => {
    routes['GET /api/job/j1'] = () => ({ id: 'j1', kind: 'tracks', status: 'error', progress: 0.3, message: '', result: null, startedAt: 0, error: { code: 'ffmpeg-failed', message: 'x', detail: 's' } })
    await openPath('C:/clips/a.mkv')
    expect(toast).toHaveBeenCalledWith('ffmpeg failed.')
    expect(player.load).not.toHaveBeenCalled()
  })

  it('cancelling the extraction empties the tab instead of leaving a half-open clip', async () => {
    routes['GET /api/job/j1'] = () => ({ id: 'j1', kind: 'tracks', status: 'cancelled', progress: 0.3, message: '', result: null, error: null, startedAt: 0 })
    await openPath('C:/clips/a.mkv')
    expect(tabs()[0]).toMatchObject({ media: null, path: null, name: '' })
    expect(player.load).not.toHaveBeenCalled()
  })
})

describe('switching tabs', () => {
  it('keeps each tab\'s position, volumes and mute, and restores them when coming back', async () => {
    await openPath('C:/clips/a.mkv')
    const a = tabs()[0].id
    player.vols = [0.5, 1, 1]
    player.muted = [false, true, false]
    player.solo = [false, false, false]
    vi.spyOn(player, 'time', 'get').mockReturnValue(3)

    await openPath('C:/clips/b.mkv', { newTab: true })
    expect(tabs()[0]).toMatchObject({ position: 3, volumes: [0.5, 1, 1], muted: [false, true, false] })
    expect(tabs()[1]).toMatchObject({ position: 0, volumes: [] })

    await activate(a)
    expect(loadArg()).toMatchObject({ volumes: [0.5, 1, 1], muted: [false, true, false] })
    expect(player.seek).toHaveBeenCalledWith(3)
  })

  it('does not save a mix for a tab that never finished loading', async () => {
    await openPath('C:/clips/a.mkv')
    const a = tabs()[0].id
    useStore.getState().patchTab(a, { volumes: [0.2, 0.2, 0.2] })
    newEmptyTab() // switches away; the loaded tab is saved
    const b = tabs()[1].id
    useStore.getState().openInTab(b, 'C:/clips/b.mkv', media('C:/clips/b.mkv', 3)) // b never loaded into the player
    player.vols = [9, 9, 9]
    await activate(a) // would save b's (never loaded) tab if unguarded
    expect(tabs().find((t) => t.id === b)!.volumes).toEqual([])
  })

  it('activating a tab without a clip empties the player', async () => {
    await openPath('C:/clips/a.mkv')
    newEmptyTab()
    expect(player.unload).toHaveBeenCalled()
    expect(useStore.getState().activeId).toBe(tabs()[1].id)
  })
})

describe('closing tabs', () => {
  it('closing the active tab loads the tab that takes its place', async () => {
    await openPath('C:/clips/a.mkv')
    await openPath('C:/clips/b.mkv', { newTab: true })
    vi.mocked(player.load).mockClear()
    closeTab(tabs()[1].id)
    expect(useStore.getState().activeId).toBe(tabs()[0].id)
    await vi.waitFor(() => expect(player.load).toHaveBeenCalledTimes(1))
    expect(loadArg().media.path).toBe('C:/clips/a.mkv')
  })

  it('closing a background tab leaves playback alone', async () => {
    await openPath('C:/clips/a.mkv')
    await openPath('C:/clips/b.mkv', { newTab: true })
    vi.mocked(player.unload).mockClear()
    closeTab(tabs()[0].id)
    expect(player.unload).not.toHaveBeenCalled()
  })

  it('closing the last tab empties the player', async () => {
    await openPath('C:/clips/a.mkv')
    closeTab(tabs()[0].id)
    expect(player.unload).toHaveBeenCalled()
    expect(useStore.getState().activeId).toBeNull()
  })
})

describe('library walk and rating', () => {
  const clip = (name: string, rating = 0): Clip => ({ path: `C:/c/${name}`, name, root: 'C:/c', folder: '', size: 1, mtimeMs: 1, rating })

  it('next and previous open the neighbour in display order and start playing', async () => {
    useStore.setState({ clips: [clip('a.mkv'), clip('b.mkv'), clip('c.mkv')] })
    await openPath('C:/c/b.mkv')
    step('forward')
    await vi.waitFor(() => expect(player.play).toHaveBeenCalledTimes(1))
    expect(tabs()[0].path).toBe('C:/c/c.mkv')
    step('forward') // c is last: nothing happens
    await new Promise((r) => setTimeout(r, 20))
    expect(tabs()[0].path).toBe('C:/c/c.mkv')
    step('backward')
    await vi.waitFor(() => expect(tabs()[0].path).toBe('C:/c/b.mkv'))
  })

  it('rating is saved on the server and shown in the library and the tab', async () => {
    useStore.setState({ clips: [clip('a.mkv')] })
    await openPath('C:/c/a.mkv')
    await setRating(8)
    expect(calls).toContain('POST /api/rating')
    expect(useStore.getState().clips[0].rating).toBe(8)
    expect(tabs()[0].rating).toBe(8)
  })

  it('rating with no clip open does nothing', async () => {
    await setRating(5)
    expect(calls).not.toContain('POST /api/rating')
  })
})

describe('library folders and clip actions', () => {
  const clip = (name: string): Clip => ({ path: `C:/c/${name}`, name, root: 'C:/c', folder: '', size: 1, mtimeMs: 1, rating: 0 })
  beforeEach(() => {
    routes['POST /api/dialog/folder'] = () => ({ path: 'D:/OBS' })
    routes['POST /api/roots/add'] = () => ({})
    routes['POST /api/roots/remove'] = () => ({})
    routes['POST /api/reveal'] = () => ({ ok: true })
    routes['POST /api/delete'] = () => ({ ok: true })
    routes['GET /api/library'] = () => ({ roots: ['D:/OBS'], clips: [clip('new.mkv')] })
  })

  it('adding a folder asks the dialog, registers it and reloads the list', async () => {
    await addRoot()
    expect(calls.filter((c) => /dialog\/folder|roots\/add|api\/state|api\/library/.test(c))).toEqual([
      'POST /api/dialog/folder', 'POST /api/roots/add', 'GET /api/state', 'GET /api/library',
    ])
    expect(useStore.getState().clips.map((c) => c.name)).toEqual(['new.mkv'])
  })

  it('cancelling the folder dialog changes nothing', async () => {
    routes['POST /api/dialog/folder'] = () => ({ path: null })
    await addRoot()
    expect(calls).not.toContain('POST /api/roots/add')
  })

  it('removing a folder reloads the list', async () => {
    await removeRoot('C:/c')
    expect(calls).toEqual(['POST /api/roots/remove', 'GET /api/library'])
  })

  it('reveal asks the server to show the file', async () => {
    await revealClip('C:/c/a.mkv')
    expect(calls).toEqual(['POST /api/reveal'])
  })

  it('deleting a clip recycles it, closes every tab showing it and refreshes the library', async () => {
    useStore.setState({ clips: [clip('a.mkv'), clip('b.mkv')] })
    await openPath('C:/c/a.mkv')
    await openPath('C:/c/b.mkv', { newTab: true })
    await openPath('C:/c/a.mkv', { newTab: true })
    expect(tabs()).toHaveLength(3)
    await deleteClip(clip('a.mkv'))
    expect(calls).toContain('POST /api/delete')
    expect(tabs().map((t) => t.name)).toEqual(['b.mkv'])
    expect(useStore.getState().clips.map((c) => c.name)).toEqual(['new.mkv'])
  })

  it('a refused delete keeps the tabs and tells the user', async () => {
    routes['POST /api/delete'] = () => err(403, 'path-not-allowed')
    await openPath('C:/c/a.mkv')
    await deleteClip(clip('a.mkv'))
    expect(tabs()).toHaveLength(1)
    expect(toast).toHaveBeenCalled()
  })
})

describe('language', () => {
  it('switches the interface as soon as the language setting changes', async () => {
    const { bindLanguage } = await import('./controller')
    const { t } = await import('@/i18n')
    bindLanguage()
    useStore.setState({ settings: { language: 'en' } as never })
    expect(t('library')).toBe('Library')
    useStore.setState({ settings: { language: 'tr' } as never })
    expect(t('library')).toBe('Kitaplık')
    expect(document.documentElement.lang).toBe('tr')
    useStore.setState({ settings: { language: 'en' } as never })
    expect(t('library')).toBe('Library')
  })
})

describe('first load', () => {
  it('when the server cannot be reached a banner offers a retry, and retrying recovers', async () => {
    const { loadInitial } = await import('./controller')
    routes['GET /api/library'] = () => ({ roots: ['C:/c'], clips: [clip('a.mkv')] })
    const good = routes['GET /api/state']
    routes['GET /api/state'] = () => err(500, 'internal')
    await loadInitial()
    expect(useUi.getState().banner).toEqual({ kind: 'offline' })
    expect(tabs()).toHaveLength(0)

    routes['GET /api/state'] = good
    await loadInitial()
    expect(useUi.getState().banner).toBeNull()
    expect(tabs()).toHaveLength(1)
    expect(useStore.getState().clips.map((c) => c.name)).toEqual(['a.mkv'])

    await loadInitial() // a second retry does not add another tab
    expect(tabs()).toHaveLength(1)
  })

  function clip(name: string): Clip {
    return { path: `C:/c/${name}`, name, root: 'C:/c', folder: '', size: 1, mtimeMs: 1, rating: 0 }
  }
})

describe('updates', () => {
  afterEach(() => { vi.useRealTimers() })

  it('a downloaded update shows up as soon as the shell reports it', async () => {
    const { pollUpdate } = await import('./controller')
    vi.useFakeTimers()
    routes['GET /api/update'] = () => ({ status: 'downloading', version: '1.2.0' })
    await pollUpdate()
    expect(useUi.getState().update).toBeNull()
    routes['GET /api/update'] = () => ({ status: 'ready', version: '1.2.0' })
    await vi.advanceTimersByTimeAsync(60_000)
    expect(useUi.getState().update).toBe('1.2.0')
    const n = calls.filter((c) => c === 'GET /api/update').length
    await vi.advanceTimersByTimeAsync(180_000)
    expect(calls.filter((c) => c === 'GET /api/update')).toHaveLength(n) // it stops asking once ready
  })

  it('a browser tab or dev run (updates off) asks once and stays quiet', async () => {
    const { pollUpdate } = await import('./controller')
    vi.useFakeTimers()
    routes['GET /api/update'] = () => ({ status: 'off' })
    await pollUpdate()
    await vi.advanceTimersByTimeAsync(300_000)
    expect(calls.filter((c) => c === 'GET /api/update')).toHaveLength(1)
    expect(useUi.getState().update).toBeNull()
  })

  it('restarting to update asks the shell to install', async () => {
    const { installUpdate } = await import('./controller')
    routes['POST /api/update/install'] = () => ({ ok: true })
    await installUpdate()
    expect(calls).toContain('POST /api/update/install')
  })
})

describe('files from the desktop shell', () => {
  afterEach(() => { delete (window as unknown as { mixlaneNative?: unknown }).mixlaneNative })

  const install = () => {
    let cb: ((p: string) => void) | null = null
    ;(window as unknown as { mixlaneNative: unknown }).mixlaneNative = { onOpenFile: (f: (p: string) => void) => { cb = f } }
    bindNativeFiles()
    return (p: string) => cb!(p)
  }

  it('a browser has no bridge and nothing happens', () => {
    expect(() => bindNativeFiles()).not.toThrow()
  })

  it('a file the app is asked to open lands in the empty first tab', async () => {
    useStore.getState().addTab()
    const open = install()
    open('C:/clips/a.mkv')
    await vi.waitFor(() => expect(player.load).toHaveBeenCalledTimes(1))
    expect(tabs()).toHaveLength(1)
    expect(tabs()[0]).toMatchObject({ name: 'a.mkv', path: 'C:/clips/a.mkv' })
  })

  it('several files at once each get a tab, in order, and none replaces another', async () => {
    useStore.getState().addTab()
    const open = install()
    open('C:/clips/a.mkv')
    open('C:/clips/b.mkv')
    open('C:/clips/c.mkv')
    await vi.waitFor(() => expect(player.load).toHaveBeenCalledTimes(3))
    expect(tabs().map((t) => t.name)).toEqual(['a.mkv', 'b.mkv', 'c.mkv'])
    expect(useStore.getState().activeId).toBe(tabs()[2].id)
  })

  it('with a clip already open, the new file opens beside it', async () => {
    await openPath('C:/clips/old.mkv')
    const open = install()
    open('C:/clips/new.mkv')
    await vi.waitFor(() => expect(tabs()).toHaveLength(2))
    expect(tabs().map((t) => t.name)).toEqual(['old.mkv', 'new.mkv'])
  })

  it('the opened file starts playing; of several, only the last', async () => {
    useStore.getState().addTab()
    const open = install()
    open('C:/clips/a.mkv')
    open('C:/clips/b.mkv')
    await vi.waitFor(() => expect(player.play).toHaveBeenCalled())
    expect(player.load).toHaveBeenCalledTimes(2)
    expect(player.play).toHaveBeenCalledTimes(1)
    expect(tabs().find((t) => t.id === useStore.getState().activeId)?.name).toBe('b.mkv')
  })

  it('a file that fails to open does not start the clip that was there', async () => {
    await openPath('C:/clips/old.mkv')
    const open = install()
    routes['POST /api/open'] = () => err(400, 'not-a-video')
    open('C:/clips/bad.mkv')
    await vi.waitFor(() => expect(toast).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r))
    expect(player.play).not.toHaveBeenCalled()
  })

  it('does not wait for the library scan, and picks up the rating once it is read', async () => {
    let finish!: (lib: unknown) => void
    const scan = new Promise((r) => (finish = r))
    routes['GET /api/library'] = () => ({ ok: true, status: 200, json: () => scan })
    // like the preload: a file that came before the page was ready is handed over on binding
    ;(window as unknown as { mixlaneNative: unknown }).mixlaneNative = { onOpenFile: (f: (p: string) => void) => f('C:/clips/a.mkv') }
    const initial = loadInitial()
    await vi.waitFor(() => expect(player.play).toHaveBeenCalled())
    expect(tabs()).toHaveLength(1)
    finish({ roots: [], clips: [{ path: 'C:/clips/a.mkv', name: 'a.mkv', rating: 7 }] })
    await initial
    expect(tabs()[0].rating).toBe(7)
  })

  it('a file the server refuses shows the error and the next one still opens', async () => {
    useStore.getState().addTab()
    const open = install()
    routes['POST /api/open'] = (b) => (String(b.path).endsWith('bad.mkv') ? err(400, 'not-a-video') : media(String(b.path), 3))
    open('C:/clips/bad.mkv')
    open('C:/clips/good.mkv')
    await vi.waitFor(() => expect(tabs().some((t) => t.name === 'good.mkv')).toBe(true))
    expect(toast).toHaveBeenCalled()
    expect(tabs().some((t) => t.name === 'bad.mkv')).toBe(false)
  })
})
