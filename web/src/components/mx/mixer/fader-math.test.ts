import { channelColor, clampPercent, trackName, valueFromKey, valueFromPointer } from './fader-math'

const box = { left: 100, top: 50, width: 40, height: 162 } // 150 px of travel after the 6 px insets

describe('valueFromPointer', () => {
  it('vertical: bottom is 0, top is 200, middle is 100', () => {
    expect(valueFromPointer('vertical', box, { x: 120, y: 50 + 162 - 6 })).toBe(0)
    expect(valueFromPointer('vertical', box, { x: 120, y: 50 + 6 })).toBe(200)
    expect(valueFromPointer('vertical', box, { x: 120, y: 50 + 81 })).toBe(100)
  })
  it('stays inside 0..200 past the ends', () => {
    expect(valueFromPointer('vertical', box, { x: 0, y: -999 })).toBe(200)
    expect(valueFromPointer('vertical', box, { x: 0, y: 9999 })).toBe(0)
  })
  it('horizontal: left is 0, right is 200', () => {
    const h = { left: 10, top: 0, width: 216, height: 20 }
    expect(valueFromPointer('horizontal', h, { x: 10 + 8, y: 5 })).toBe(0)
    expect(valueFromPointer('horizontal', h, { x: 10 + 216 - 8, y: 5 })).toBe(200)
    expect(valueFromPointer('horizontal', h, { x: 10 + 108, y: 5 })).toBe(100)
  })
})

describe('valueFromKey', () => {
  it('arrows step, page keys step four times, Home/End jump', () => {
    expect(valueFromKey('ArrowUp', 100, 5)).toBe(105)
    expect(valueFromKey('ArrowRight', 100, 5)).toBe(105)
    expect(valueFromKey('ArrowDown', 100, 5)).toBe(95)
    expect(valueFromKey('PageUp', 100, 5)).toBe(120)
    expect(valueFromKey('PageDown', 100, 5)).toBe(80)
    expect(valueFromKey('Home', 100, 5)).toBe(0)
    expect(valueFromKey('End', 100, 5)).toBe(200)
  })
  it('clamps and ignores other keys', () => {
    expect(valueFromKey('ArrowUp', 199, 5)).toBe(200)
    expect(valueFromKey('ArrowDown', 2, 5)).toBe(0)
    expect(valueFromKey('a', 100, 5)).toBeNull()
  })
  it('clampPercent rounds', () => {
    expect(clampPercent(99.6)).toBe(100)
    expect(clampPercent(-4)).toBe(0)
    expect(clampPercent(250)).toBe(200)
  })
})

describe('track names and colours', () => {
  it('names the recorder tracks System sound and Microphone', () => {
    const known = { system: 'System sound', mic: 'Microphone' }
    expect(trackName({ title: 'System sounds', lang: null }, 0, 'Track', known)).toBe('System sound')
    expect(trackName({ title: 'Microphone', lang: null }, 1, 'Track', known)).toBe('Microphone')
    expect(trackName({ title: 'Game', lang: null }, 2, 'Track', known)).toBe('Game')
  })

  it('title, else language, else numbered', () => {
    expect(trackName({ title: ' Game ', lang: 'eng' }, 0, 'Track')).toBe('Game')
    expect(trackName({ title: null, lang: 'eng' }, 1, 'Track')).toBe('ENG')
    expect(trackName({ title: '  ', lang: null }, 2, 'Track')).toBe('Track 3')
  })
  it('colours cycle through the six channel colours', () => {
    expect(channelColor(0)).toBe('var(--ch-1)')
    expect(channelColor(5)).toBe('var(--ch-6)')
    expect(channelColor(6)).toBe('var(--ch-1)')
  })
})
