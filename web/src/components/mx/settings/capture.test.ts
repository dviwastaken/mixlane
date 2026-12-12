import { DEFAULT_BINDINGS } from '@core/keybinds.js'
import { captureKey } from './capture'

const press = (code: string, mods: Partial<{ ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean }> = {}) =>
  ({ code, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...mods })
const b = { ...DEFAULT_BINDINGS }

it('takes a free key and reports the chord with its modifiers', () => {
  expect(captureKey(press('KeyG'), 'fullscreen', b)).toEqual({ kind: 'set', chord: 'KeyG' })
  expect(captureKey(press('KeyG', { ctrlKey: true, shiftKey: true }), 'fullscreen', b)).toEqual({ kind: 'set', chord: 'Ctrl+Shift+KeyG' })
})

it('a key already used by another action is refused and names that action', () => {
  expect(captureKey(press('Space'), 'fullscreen', b)).toEqual({ kind: 'error', reason: 'conflict', with: 'playPause' })
  expect(captureKey(press('KeyL'), 'fullscreen', b)).toEqual({ kind: 'error', reason: 'conflict', with: 'toggleLibrary' })
})

it('the action\'s own key is not a conflict', () => {
  expect(captureKey(press('Space'), 'playPause', b)).toEqual({ kind: 'set', chord: 'Space' })
})

it.each(['F5', 'F11', 'F12', 'Tab', 'Enter'])('%s is reserved for the browser and refused', (code) => {
  expect(captureKey(press(code), 'fullscreen', b)).toEqual({ kind: 'error', reason: 'bad' })
})

it.each([['KeyW'], ['KeyT'], ['KeyR'], ['KeyN'], ['KeyQ']])('Ctrl+%s is reserved', (code) => {
  expect(captureKey(press(code, { ctrlKey: true }), 'fullscreen', b)).toEqual({ kind: 'error', reason: 'bad' })
})

it('Escape cancels, and a lone modifier keeps waiting', () => {
  expect(captureKey(press('Escape'), 'fullscreen', b)).toEqual({ kind: 'cancel' })
  for (const m of ['ShiftLeft', 'ControlRight', 'AltLeft', 'MetaLeft']) expect(captureKey(press(m), 'fullscreen', b)).toEqual({ kind: 'wait' })
})
