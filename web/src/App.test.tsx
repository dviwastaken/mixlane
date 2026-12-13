import { act, render, screen, waitFor } from '@testing-library/react'
import App from './App'
import { useStore } from '@/store'
import { useUi } from '@/store/ui'

const state = { version: '1.0.0', platform: 'win32', ffmpeg: { available: true, version: '7', encoders: ['libx264'] },
  settings: { language: 'en', roots: ['C:/Clips'], bindings: {}, autoplay: 'off', steps: { volume: 5, rating: 1, progress: 5 }, wheelOnSliders: true, recent: ['C:/Clips/last.mp4'], export: {} } }
const library = { roots: ['C:/Clips'], clips: [{ path: 'C:/Clips/Apex/a.mp4', name: 'a.mp4', root: 'C:/Clips', folder: 'Apex', size: 1, mtimeMs: 1, rating: 7 }] }

afterEach(() => vi.unstubAllGlobals())

it('boots into an empty tab with a closed library, recent clips and a disabled transport', async () => {
  document.head.innerHTML = '<meta name="mixlane-token" content="t0k">'
  localStorage.setItem('mx.libraryOpen', 'true') // an old saved "open" must not reopen it
  useStore.setState(useStore.getInitialState(), true)
  useUi.setState(useUi.getInitialState(), true)
  vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, json: async () => (url === '/api/state' ? state : library) })))
  render(<App />)

  expect(await screen.findByRole('tab', { name: /New tab/ })).toHaveAttribute('aria-selected', 'true')
  expect(useUi.getState().libraryOpen).toBe(false)
  expect(screen.queryByText('Apex')).not.toBeInTheDocument()
  expect(screen.getAllByRole('separator')).toHaveLength(1)
  expect(screen.getByRole('separator')).toHaveAttribute('aria-valuenow', '124') // the mixer starts at its smallest height
  act(() => useUi.getState().setLibraryOpen(true))
  expect(await screen.findByText('Apex')).toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: 'Open files' }).length).toBeGreaterThan(1) // top bar, stage, library
  expect(screen.getByRole('button', { name: 'last.mp4' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Play / pause' })).toBeDisabled()
  await waitFor(() => expect(document.documentElement.lang).toBe('en'))
  expect(screen.getAllByRole('separator')).toHaveLength(2)
})
