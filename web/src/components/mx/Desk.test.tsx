import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Desk } from './Desk'
import { useStore } from '@/store'
import { useUi } from '@/store/ui'
import { setLang } from '@/i18n'
import { player } from '@/player/instance'
import type { Media, Settings } from '@/lib/types'
import * as controller from '@/app/controller'

vi.mock('@/app/controller', () => ({ step: vi.fn(), setRating: vi.fn().mockResolvedValue(undefined), toggleFullscreen: vi.fn() }))

const media = { path: 'a', duration: 6, size: 1, container: null, video: null, audio: [] } as Media
const view = () => render(<TooltipProvider><Desk /></TooltipProvider>)

beforeEach(() => {
  setLang('en')
  vi.clearAllMocks()
  document.head.innerHTML = '<meta name="mixlane-token" content="t">'
  useStore.setState(useStore.getInitialState(), true)
})
afterEach(() => vi.restoreAllMocks())

const withClip = (rating = 0) => {
  const id = useStore.getState().addTab('C:/a.mkv')
  useStore.getState().openInTab(id, 'C:/a.mkv', media)
  useStore.getState().patchTab(id, { rating })
}

it('transport keys are disabled until a clip is open', () => {
  view()
  for (const n of ['Previous', 'Play / pause', 'Next']) expect(screen.getByRole('button', { name: n })).toBeDisabled()
  expect(screen.getByRole('slider', { name: 'Rating' })).toHaveAttribute('aria-disabled', 'true')
})

it('play toggles the player; prev and next step through the library', () => {
  withClip()
  const toggle = vi.spyOn(player, 'toggle').mockImplementation(() => {})
  view()
  fireEvent.click(screen.getByRole('button', { name: 'Play / pause' }))
  expect(toggle).toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  expect(controller.step).toHaveBeenCalledWith('forward')
  fireEvent.click(screen.getByRole('button', { name: 'Previous' }))
  expect(controller.step).toHaveBeenCalledWith('backward')
})

it('shows the clip rating and saves a change from the keyboard', async () => {
  withClip(6)
  view()
  expect(screen.getByRole('slider', { name: 'Rating' })).toHaveAttribute('aria-valuenow', '6')
  fireEvent.keyDown(screen.getByRole('slider', { name: 'Rating' }), { key: 'ArrowUp' })
  await waitFor(() => expect(controller.setRating).toHaveBeenCalledWith(7))
})

it('the autoplay key cycles off, forward, backward and saves the setting', async () => {
  useStore.setState({ settings: { autoplay: 'off', steps: { volume: 5, rating: 1, progress: 5 } } as Settings })
  const put = vi.fn(async (_u: string, init: RequestInit) => ({ ok: true, json: async () => ({ ...useStore.getState().settings, ...JSON.parse(init.body as string) }) }))
  vi.stubGlobal('fetch', put)
  view()
  fireEvent.click(screen.getByRole('button', { name: 'Autoplay off' }))
  await waitFor(() => expect(useStore.getState().settings?.autoplay).toBe('forward'))
  expect(put.mock.calls[0][1]).toMatchObject({ method: 'PUT', body: '{"autoplay":"forward"}' })
  expect(await screen.findByRole('button', { name: 'Next clip after end' })).toHaveAttribute('aria-pressed', 'true')
  vi.unstubAllGlobals()
})

it('the speed key shows the current rate', () => {
  view()
  expect(screen.getByRole('button', { name: 'Speed' })).toHaveTextContent('1×')
  player.setRate(1.5)
  return waitFor(() => expect(screen.getByRole('button', { name: 'Speed' })).toHaveTextContent('1.5×')).finally(() => player.setRate(1))
})

describe('compact mode', () => {
  let observed: (() => void) | null
  let height = 292
  beforeEach(() => {
    observed = null
    vi.stubGlobal('ResizeObserver', class { constructor(cb: () => void) { observed = cb } observe() {} disconnect() {} })
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => height)
    const id = useStore.getState().addTab('C:/a.mkv')
    useStore.getState().openInTab(id, 'C:/a.mkv', { ...media, audio: [{ index: 0, codec: 'aac', channels: 2, lang: null, title: 'Game' }] })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('tall desk keeps vertical faders; a short one switches every fader to horizontal', async () => {
    const { container } = view()
    const desk = container.querySelector('.desk')!
    expect(desk).toHaveAttribute('data-mode', 'full')
    expect(screen.getByRole('slider', { name: 'Game' })).toHaveAttribute('aria-orientation', 'vertical')

    height = 150
    observed!()
    await waitFor(() => expect(desk).toHaveAttribute('data-mode', 'compact'))
    expect(screen.getByRole('slider', { name: 'Game' })).toHaveAttribute('aria-orientation', 'horizontal')

    height = 232
    observed!()
    await waitFor(() => expect(desk).toHaveAttribute('data-mode', 'full'))
  })
})

describe('export key', () => {
  it('is disabled without a clip and opens the export dialog with one', () => {
    useUi.setState({ exportOpen: false })
    const { unmount } = view()
    expect(screen.getByRole('button', { name: 'Export' })).toBeDisabled()
    unmount()
    withClip()
    view()
    fireEvent.click(screen.getByRole('button', { name: 'Export' }))
    expect(useUi.getState().exportOpen).toBe(true)
    useUi.setState({ exportOpen: false })
  })
})
