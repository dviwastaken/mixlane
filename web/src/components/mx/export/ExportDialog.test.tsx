import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { TooltipProvider } from '@/components/ui/tooltip'
import { ExportDialog } from './ExportDialog'
import { useStore } from '@/store'
import { useUi } from '@/store/ui'
import { setLang } from '@/i18n'
import { player } from '@/player/instance'
import type { Job, Media, Settings } from '@/lib/types'
import * as controller from '@/app/controller'

vi.mock('@/app/controller', () => ({ revealClip: vi.fn(), syncFfmpegBanner: vi.fn() }))

const media = {
  path: 'C:\\clips\\a.mkv', duration: 6, size: 1, container: null, video: null,
  audio: [{ index: 0, codec: 'aac', channels: 2, lang: null, title: 'Game' }, { index: 1, codec: 'aac', channels: 2, lang: null, title: 'Mic' }],
} as Media
const exportSettings = { mode: 'size', targetMB: 25, encoder: 'libx264', audioKbps: 128, twoPass: false, loudnorm: false, dropMuted: true, copyToClipboard: false }

type Reply = unknown | (() => unknown)
let routes: Record<string, Reply>
let calls: { key: string; body: any }[]
const ok = (json: unknown) => ({ ok: true, status: 200, json: async () => json })
const job = (status: Job['status'], extra: Partial<Job> = {}): Job => ({ id: 'e1', kind: 'export', status, progress: 0, message: '', result: null, error: null, startedAt: 0, ...extra })

beforeEach(() => {
  setLang('en')
  vi.clearAllMocks()
  document.head.innerHTML = '<meta name="mixlane-token" content="t">'
  useStore.setState(useStore.getInitialState(), true)
  useUi.setState(useUi.getInitialState(), true)
  useStore.setState({ settings: { export: exportSettings, steps: { volume: 5, rating: 1, progress: 5 } } as unknown as Settings, ffmpeg: { available: true, version: '7', encoders: ['libx264', 'h264_nvenc'] } })
  const id = useStore.getState().addTab('C:\\clips\\a.mkv')
  useStore.getState().openInTab(id, 'C:\\clips\\a.mkv', media)
  useUi.setState({ exportOpen: true })
  vi.spyOn(player, 'effectiveVolumes').mockReturnValue([1, 0])
  vi.spyOn(player, 'time', 'get').mockReturnValue(2.5)
  calls = []
  routes = {
    'POST /api/export': { jobId: 'e1' },
    'GET /api/job/e1': () => job('done', { progress: 1, result: { output: 'C:\\clips\\a_MIXED.mp4', bytes: 5 * 1048576, targetBytes: 25 * 1048576, kept: true } }),
    'PUT /api/settings': () => ({ ...useStore.getState().settings, export: exportSettings }),
    'GET /api/library': { roots: [], clips: [] },
    'GET /api/state': { version: '1', platform: 'win32', settings: { export: exportSettings }, ffmpeg: { available: true, version: '7', encoders: [] } },
  }
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${url}`
    calls.push({ key, body: init.body ? JSON.parse(init.body as string) : undefined })
    const r = routes[key]
    if (r === undefined) return { ok: false, status: 404, json: async () => ({ error: { code: 'not-found' } }) }
    const out = typeof r === 'function' ? (r as () => unknown)() : r
    return out && typeof out === 'object' && 'ok' in (out as object) && 'json' in (out as object) ? out : ok(out)
  }))
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const ui = <TooltipProvider><ExportDialog /></TooltipProvider>
const dialog = () => screen.getByRole('dialog')
const type = (label: RegExp | string, value: string) => fireEvent.change(within(dialog()).getByLabelText(label), { target: { value } })
const closeButton = () => within(dialog().querySelector('[data-slot=dialog-footer]') as HTMLElement).getByRole('button', { name: 'Close' })
const start = () => fireEvent.click(within(dialog()).getByRole('button', { name: 'Export' }))
const exported = () => calls.find((c) => c.key === 'POST /api/export')?.body

describe('opening', () => {
  it('shows nothing without an open clip or when closed', () => {
    useUi.setState({ exportOpen: false })
    render(ui)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('starts from the remembered options, the clip path and the heard mix', () => {
    useStore.getState().patchTab(useStore.getState().activeId!, { markIn: 1, markOut: 4.5 })
    render(ui)
    expect(within(dialog()).getByLabelText('Output')).toHaveValue('C:\\clips\\a_MIXED.mp4')
    expect(within(dialog()).getByLabelText('Start')).toHaveValue('0:01')
    expect(within(dialog()).getByLabelText('End')).toHaveValue('0:04.5')
    expect(within(dialog()).getByLabelText('Target size (MB)')).toHaveValue(25)
    const chips = within(dialog()).getByLabelText('Tracks in mix')
    expect(chips).toHaveTextContent('Game100%')
    expect(chips).toHaveTextContent('Microphone0%')
  })

  it('shows only what applies to the chosen mode and output', () => {
    render(ui)
    expect(within(dialog()).getByLabelText('Target size (MB)')).toBeInTheDocument()
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Quality' }))
    expect(within(dialog()).queryByLabelText('Target size (MB)')).toBeNull()
    expect(within(dialog()).getByRole('button', { name: 'Quality' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(within(dialog()).getByRole('switch', { name: 'Clipboard only' }))
    expect(within(dialog()).queryByLabelText('Output')).toBeNull()
  })

  it('two-pass is available only for size mode with x264', () => {
    render(ui)
    fireEvent.click(within(dialog()).getByText('Encoder', { selector: 'button *, button' }))
    const two = within(dialog()).getByRole('switch', { name: 'Two-pass' })
    expect(two).toBeEnabled()
    fireEvent.change(within(dialog()).getByLabelText('Encoder', { selector: 'select' }), { target: { value: 'h264_nvenc' } })
    expect(two).toBeDisabled()
  })
})

describe('form helpers', () => {
  it('"use playhead" fills start and end from the current position', () => {
    render(ui)
    const [startNow, endNow] = within(dialog()).getAllByRole('button', { name: 'Use playhead' })
    fireEvent.click(startNow)
    fireEvent.click(endNow)
    expect(within(dialog()).getByLabelText('Start')).toHaveValue('0:02.5')
    expect(within(dialog()).getByLabelText('End')).toHaveValue('0:02.5')
  })

  it('size presets set the target', () => {
    render(ui)
    fireEvent.click(within(dialog()).getByRole('button', { name: '50 MB' }))
    expect(within(dialog()).getByLabelText('Target size (MB)')).toHaveValue(50)
  })

  it('Browse takes the path from the native save dialog', async () => {
    routes['POST /api/dialog/save'] = { path: 'D:\\out\\best.mp4' }
    render(ui)
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Browse' }))
    await waitFor(() => expect(within(dialog()).getByLabelText('Output')).toHaveValue('D:\\out\\best.mp4'))
    expect(calls.find((c) => c.key === 'POST /api/dialog/save')!.body).toEqual({ dir: 'C:\\clips', name: 'a_MIXED.mp4' })
  })
})

describe('validation', () => {
  it.each([
    ['not a time', { start: 'abc' }, 'Use SS, MM:SS or HH:MM:SS.'],
    ['start after end', { start: '0:04', end: '0:02' }, 'Start must be before end.'],
    ['empty path', { path: '' }, 'Choose an output file or Clipboard only.'],
    ['bad size', { size: '0' }, 'Target size must be a positive number.'],
  ])('%s is explained and nothing is sent', async (_n, v: { start?: string; end?: string; path?: string; size?: string }, message) => {
    render(ui)
    if (v.start) type('Start', v.start)
    if (v.end) type('End', v.end)
    if (v.path !== undefined) type('Output', v.path)
    if (v.size) type('Target size (MB)', v.size)
    start()
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(exported()).toBeUndefined()
  })
})

describe('exporting', () => {
  it('sends exactly the mix that is heard, the cut and the options, then reports the result', async () => {
    render(ui)
    type('Start', '0:01')
    type('End', '0:04')
    type('Target size (MB)', '10')
    start()
    await waitFor(() => expect(dialog()).toHaveTextContent('Done: 5.0 MB / 25'), { timeout: 3000 })
    expect(exported()).toMatchObject({ path: 'C:\\clips\\a.mkv', volumes: [1, 0], start: 1, end: 4, outputPath: 'C:\\clips\\a_MIXED.mp4', mode: 'size', targetMB: 10, encoder: 'libx264', dropMuted: true })
    expect(calls.map((c) => c.key)).toContain('PUT /api/settings')
    expect(calls.find((c) => c.key === 'PUT /api/settings')!.body).toMatchObject({ export: { targetMB: 10 } })
    expect(calls.map((c) => c.key)).toContain('GET /api/library') // the new file shows up
    expect(useStore.getState().tabs[0]).toMatchObject({ markIn: 1, markOut: 4, exportPath: 'C:\\clips\\a_MIXED.mp4' })
  })

  it('after success the action becomes "Show" and reveals the file', async () => {
    render(ui)
    start()
    const show = await screen.findByRole('button', { name: 'Show' }, { timeout: 3000 })
    fireEvent.click(show)
    expect(controller.revealClip).toHaveBeenCalledWith('C:\\clips\\a_MIXED.mp4')
    expect(within(dialog()).queryByRole('button', { name: 'Export' })).toBeNull()
  })

  it('reports clipboard copy, a changed extension and a failed copy', async () => {
    routes['GET /api/job/e1'] = () => job('done', { result: { output: 'o', bytes: 1048576, clipboard: true, notice: { extChanged: '.mkv', clipboardFailed: true } } })
    render(ui)
    start()
    await waitFor(() => expect(dialog()).toHaveTextContent('Copied'), { timeout: 3000 })
    expect(dialog()).toHaveTextContent('Saved as .mkv')
    expect(dialog()).toHaveTextContent('Clipboard copy failed')
  })

  it('clipboard-only sends no output path', async () => {
    render(ui)
    fireEvent.click(within(dialog()).getByRole('switch', { name: 'Clipboard only' }))
    start()
    await waitFor(() => expect(exported()).toBeDefined())
    expect(exported().outputPath).toBeNull()
  })

  it('shows progress with the phase while it runs', async () => {
    let n = 0
    routes['GET /api/job/e1'] = () => (n++ < 3 ? job('running', { progress: 0.4, message: 'pass2' }) : job('done', { progress: 1, result: { output: 'o', bytes: 1048576 } }))
    render(ui)
    start()
    expect(await screen.findByText('Pass 2/2 40%', {}, { timeout: 3000 })).toBeInTheDocument()
    expect(within(dialog()).getByRole('button', { name: 'Export' })).toBeDisabled()
    await waitFor(() => expect(dialog()).toHaveTextContent('Done'), { timeout: 3000 })
  })

  it('a server error is explained, with the ffmpeg output under Details, and the form stays usable', async () => {
    routes['GET /api/job/e1'] = () => job('error', { error: { code: 'ffmpeg-failed', message: 'x', detail: 'Error: boom\nstderr line' } })
    render(ui)
    start()
    const alert = await screen.findByRole('alert', {}, { timeout: 3000 })
    expect(alert).toHaveTextContent('ffmpeg failed.')
    fireEvent.click(within(alert).getByRole('button', { name: 'Details' }))
    expect(alert).toHaveTextContent('stderr line')
    expect(within(dialog()).getByRole('button', { name: 'Export' })).toBeEnabled()
  })

  it('a missing ffmpeg refreshes what the app knows about it', async () => {
    routes['GET /api/job/e1'] = () => job('error', { error: { code: 'ffmpeg-missing', message: 'x', detail: null } })
    render(ui)
    start()
    expect(await screen.findByRole('alert', {}, { timeout: 3000 })).toHaveTextContent('ffmpeg not found.')
    await waitFor(() => expect(calls.map((c) => c.key)).toContain('GET /api/state'))
  })

  it('a request refused up front is shown too', async () => {
    routes['POST /api/export'] = () => ({ ok: false, status: 403, json: async () => ({ error: { code: 'same-file', message: 'x' } }) })
    render(ui)
    start()
    expect(await screen.findByRole('alert')).toHaveTextContent('Output cannot be the source file.')
  })
})

describe('closing', () => {
  it('Close keeps the cut as marks on the timeline and closes', () => {
    render(ui)
    type('Start', '0:02')
    type('End', '0:05')
    fireEvent.click(closeButton())
    expect(useUi.getState().exportOpen).toBe(false)
    expect(useStore.getState().tabs[0]).toMatchObject({ markIn: 2, markOut: 5 })
  })

  it('Close while exporting cancels the job first', async () => {
    routes['GET /api/job/e1'] = () => job('running', { progress: 0.2 })
    routes['POST /api/job/e1/cancel'] = { ok: true }
    render(ui)
    start()
    await screen.findByRole('progressbar', {}, { timeout: 3000 })
    await waitFor(() => expect(calls.some((c) => c.key === 'GET /api/job/e1')).toBe(true))
    fireEvent.click(closeButton())
    await waitFor(() => expect(useUi.getState().exportOpen).toBe(false), { timeout: 3000 })
    expect(calls.map((c) => c.key)).toContain('POST /api/job/e1/cancel')
  })

  it('Escape closes it the same way', async () => {
    render(ui)
    fireEvent.keyDown(dialog(), { key: 'Escape' })
    await waitFor(() => expect(useUi.getState().exportOpen).toBe(false))
  })

  it('opens fresh next time: a previous error does not linger', async () => {
    const { rerender } = render(ui)
    type('Start', 'zzz')
    start()
    await screen.findByRole('alert')
    fireEvent.click(closeButton())
    useUi.setState({ exportOpen: true })
    rerender(ui)
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
