import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { DEFAULT_BINDINGS } from '@core/keybinds.js'
import { TooltipProvider } from '@/components/ui/tooltip'
import { SettingsDialog } from './SettingsDialog'
import { useStore } from '@/store'
import { useUi } from '@/store/ui'
import { setLang } from '@/i18n'
import type { Settings } from '@/lib/types'

const base = { language: 'auto', roots: [], bindings: { ...DEFAULT_BINDINGS }, autoplay: 'off', steps: { volume: 5, rating: 1, progress: 5 }, wheelOnSliders: true, recent: [], export: {} } as unknown as Settings

let puts: any[]
beforeEach(() => {
  setLang('en')
  document.head.innerHTML = '<meta name="mixlane-token" content="t">'
  useStore.setState(useStore.getInitialState(), true)
  useUi.setState(useUi.getInitialState(), true)
  useStore.setState({ settings: base })
  useUi.setState({ settingsOpen: true })
  puts = []
  // the server answers with the merged settings, like the real one
  vi.stubGlobal('fetch', vi.fn(async (_u: string, init: RequestInit) => {
    const patch = JSON.parse(init.body as string)
    puts.push(patch)
    const cur = useStore.getState().settings!
    return { ok: true, json: async () => ({ ...cur, ...patch, steps: { ...cur.steps, ...patch.steps } }) }
  }))
})
afterEach(() => vi.unstubAllGlobals())

const view = () => render(<TooltipProvider><SettingsDialog /></TooltipProvider>)
const dialog = () => screen.getByRole('dialog')
const row = (label: string) => within(dialog()).getByRole('button', { name: new RegExp(`^${label}:`) })
const keyDown = (code: string, mods: KeyboardEventInit = {}) => fireEvent.keyDown(window, { code, key: code, ...mods })

describe('general', () => {
  it('shows nothing until opened and until settings exist', () => {
    useUi.setState({ settingsOpen: false })
    expect(view().container).toBeEmptyDOMElement()
  })

  it('language keys show the current choice and save a new one', async () => {
    view()
    expect(within(dialog()).getByRole('button', { name: 'Auto' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Türkçe' }))
    await waitFor(() => expect(useStore.getState().settings!.language).toBe('tr'))
    expect(puts[0]).toEqual({ language: 'tr' })
    expect(within(dialog()).getByRole('button', { name: 'Türkçe' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('the wheel switch saves', async () => {
    view()
    fireEvent.click(within(dialog()).getByRole('switch', { name: 'Mouse wheel on sliders' }))
    await waitFor(() => expect(puts).toEqual([{ wheelOnSliders: false }]))
  })

  it('a step is saved when the field is left, only if it changed and is a number', async () => {
    view()
    const vol = within(dialog()).getByLabelText('Volume')
    fireEvent.change(vol, { target: { value: '10' } })
    expect(puts).toHaveLength(0)
    fireEvent.blur(vol)
    await waitFor(() => expect(puts).toEqual([{ steps: { volume: 10, rating: 1, progress: 5 } }]))
    fireEvent.change(within(dialog()).getByLabelText('Rating'), { target: { value: '' } })
    fireEvent.blur(within(dialog()).getByLabelText('Rating'))
    fireEvent.change(within(dialog()).getByLabelText('Seek (s)'), { target: { value: '5' } }) // unchanged
    fireEvent.blur(within(dialog()).getByLabelText('Seek (s)'))
    expect(puts).toHaveLength(1)
  })

  it('Enter also saves a step, and the field shows what the server kept', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_u: string, init: RequestInit) => {
      puts.push(JSON.parse(init.body as string))
      return { ok: true, json: async () => ({ ...base, steps: { volume: 25, rating: 1, progress: 5 } }) } // server clamps 99 to 25
    }))
    view()
    const vol = within(dialog()).getByLabelText('Volume')
    fireEvent.change(vol, { target: { value: '99' } })
    fireEvent.keyDown(vol, { key: 'Enter' })
    await waitFor(() => expect(vol).toHaveValue(25))
  })
})

describe('shortcuts', () => {
  it('lists all 12 actions with their keys', () => {
    view()
    expect(row('Play / pause')).toHaveTextContent('Space')
    expect(row('Seek back \\(large\\)')).toHaveTextContent('Shift + ←')
    expect(row('Export')).toHaveTextContent('Ctrl + E')
    expect(row('Slower')).toHaveTextContent('[')
    expect(dialog().querySelectorAll('.grid > .contents')).toHaveLength(12)
  })

  it('click, then a free key: the shortcut is saved', async () => {
    view()
    fireEvent.click(row('Fullscreen'))
    expect(row('Fullscreen')).toHaveTextContent('Press keys…')
    keyDown('KeyG')
    await waitFor(() => expect(useStore.getState().settings!.bindings.fullscreen).toBe('KeyG'))
    expect(puts[0].bindings).toMatchObject({ fullscreen: 'KeyG', playPause: 'Space' })
    expect(row('Fullscreen')).toHaveTextContent('G')
  })

  it('a key already in use is refused, saying which action has it', () => {
    view()
    fireEvent.click(row('Fullscreen'))
    keyDown('Space')
    expect(screen.getByRole('alert')).toHaveTextContent('Already used by Play / pause')
    expect(puts).toHaveLength(0)
    expect(useStore.getState().settings!.bindings.fullscreen).toBe('KeyF')
    expect(row('Fullscreen')).toHaveTextContent('F') // capture ended
  })

  it('F5 and other browser keys are refused', () => {
    view()
    fireEvent.click(row('Fullscreen'))
    keyDown('F5')
    expect(screen.getByRole('alert')).toHaveTextContent('That shortcut can’t be used.')
    expect(puts).toHaveLength(0)
  })

  it('a lone modifier keeps waiting; Escape cancels without closing the dialog', () => {
    view()
    fireEvent.click(row('Fullscreen'))
    keyDown('ShiftLeft', { shiftKey: true })
    expect(row('Fullscreen')).toHaveTextContent('Press keys…')
    keyDown('Escape')
    expect(row('Fullscreen')).toHaveTextContent('F')
    expect(useUi.getState().settingsOpen).toBe(true)
    expect(dialog()).toBeInTheDocument()
  })

  it('modifiers combine with the key', async () => {
    view()
    fireEvent.click(row('Library'))
    keyDown('KeyB', { ctrlKey: true, shiftKey: true })
    await waitFor(() => expect(useStore.getState().settings!.bindings.toggleLibrary).toBe('Ctrl+Shift+KeyB'))
  })

  it('Reset brings every default back', async () => {
    useStore.setState({ settings: { ...base, bindings: { ...DEFAULT_BINDINGS, fullscreen: 'KeyG', playPause: 'KeyP' } } })
    view()
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Reset' }))
    await waitFor(() => expect(useStore.getState().settings!.bindings).toEqual(DEFAULT_BINDINGS))
  })

  it('the next key during recording does not reach the rest of the app', () => {
    const seen = vi.fn()
    document.addEventListener('keydown', seen)
    view()
    fireEvent.click(row('Fullscreen'))
    keyDown('KeyG')
    expect(seen).not.toHaveBeenCalled()
    document.removeEventListener('keydown', seen)
  })
})

describe('closing', () => {
  it('Close closes it', () => {
    view()
    fireEvent.click(within(dialog()).getAllByRole('button', { name: 'Close' }).at(-1)!)
    expect(useUi.getState().settingsOpen).toBe(false)
  })

  it('Escape closes it when no shortcut is being recorded', async () => {
    view()
    fireEvent.keyDown(dialog(), { key: 'Escape' })
    await waitFor(() => expect(useUi.getState().settingsOpen).toBe(false))
  })
})
