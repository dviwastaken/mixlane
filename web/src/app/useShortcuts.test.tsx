import { fireEvent, render } from '@testing-library/react'
import { DEFAULT_BINDINGS } from '@core/keybinds.js'
import { useShortcuts } from './useShortcuts'
import { player } from '@/player/instance'
import { useStore } from '@/store'
import { useUi } from '@/store/ui'
import type { Media, Settings } from '@/lib/types'
import * as controller from '@/app/controller'

vi.mock('@/app/controller', () => ({ step: vi.fn(), toggleFullscreen: vi.fn(), toggleLibrary: vi.fn(), openExport: vi.fn() }))

const media = { path: 'a', duration: 6, size: 1, container: null, video: null, audio: [] } as Media
const Host = () => { useShortcuts(); return <input data-testid="field" /> }
const press = (code: string, mods: KeyboardEventInit = {}, target: Element | Window = window) => fireEvent.keyDown(target, { code, key: code, ...mods })

let toggle: ReturnType<typeof vi.spyOn>, seek: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  vi.clearAllMocks()
  useStore.setState(useStore.getInitialState(), true)
  useUi.setState(useUi.getInitialState(), true)
  useStore.setState({ settings: { bindings: { ...DEFAULT_BINDINGS }, steps: { volume: 5, rating: 1, progress: 5 } } as unknown as Settings })
  const id = useStore.getState().addTab('C:/a.mkv')
  useStore.getState().openInTab(id, 'C:/a.mkv', media)
  toggle = vi.spyOn(player, 'toggle').mockImplementation(() => {})
  seek = vi.spyOn(player, 'seek').mockImplementation(() => {})
  vi.spyOn(player, 'time', 'get').mockReturnValue(30)
  vi.spyOn(player, 'setRate').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

it('default keys run their actions', () => {
  render(<Host />)
  press('Space')
  expect(toggle).toHaveBeenCalled()
  press('ArrowRight')
  expect(seek).toHaveBeenLastCalledWith(35)
  press('ArrowLeft', { shiftKey: true })
  expect(seek).toHaveBeenLastCalledWith(0) // 30 - 5 * 6
  press('PageDown')
  expect(controller.step).toHaveBeenLastCalledWith('forward')
  press('PageUp')
  expect(controller.step).toHaveBeenLastCalledWith('backward')
  press('BracketRight')
  expect(player.setRate).toHaveBeenCalled()
  press('KeyE', { ctrlKey: true })
  expect(controller.openExport).toHaveBeenCalled()
})

it('seek length follows the progress step setting', () => {
  useStore.setState({ settings: { ...useStore.getState().settings!, steps: { volume: 5, rating: 1, progress: 10 } } })
  render(<Host />)
  press('ArrowRight')
  expect(seek).toHaveBeenLastCalledWith(40)
})

it('a rebound key works and the old one no longer does', () => {
  useStore.setState({ settings: { ...useStore.getState().settings!, bindings: { ...DEFAULT_BINDINGS, playPause: 'KeyP' } } })
  render(<Host />)
  press('Space')
  expect(toggle).not.toHaveBeenCalled()
  press('KeyP')
  expect(toggle).toHaveBeenCalledTimes(1)
})

it('typing in a text field is left alone', () => {
  const { getByTestId } = render(<Host />)
  press('Space', {}, getByTestId('field'))
  expect(toggle).not.toHaveBeenCalled()
})

it('nothing runs while a dialog is open', () => {
  const dlg = document.createElement('div')
  dlg.setAttribute('role', 'dialog')
  document.body.append(dlg)
  render(<Host />)
  press('Space')
  expect(toggle).not.toHaveBeenCalled()
  dlg.remove()
})

it('playback keys need a clip, fullscreen and library do not', () => {
  useStore.getState().patchTab(useStore.getState().activeId!, { media: null })
  render(<Host />)
  press('Space')
  expect(toggle).not.toHaveBeenCalled()
  press('KeyF')
  expect(controller.toggleFullscreen).toHaveBeenCalled()
  press('KeyL')
  expect(controller.toggleLibrary).toHaveBeenCalled()
})

it('an unbound key does nothing', () => {
  render(<Host />)
  press('KeyZ')
  expect(toggle).not.toHaveBeenCalled()
})
