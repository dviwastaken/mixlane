import { clampVolume, effectiveVolumes } from './mix'

describe('effectiveVolumes', () => {
  it('passes volumes through when nothing is muted or soloed', () => {
    expect(effectiveVolumes([1, 0.5, 2], [false, false, false], [false, false, false])).toEqual([1, 0.5, 2])
  })

  it('silences muted tracks and leaves the others untouched', () => {
    expect(effectiveVolumes([1, 1, 1], [false, true, false], [false, false, false])).toEqual([1, 0, 1])
  })

  it('a soloed track silences every track that is not soloed', () => {
    expect(effectiveVolumes([1, 0.8, 1.5], [false, false, false], [false, true, false])).toEqual([0, 0.8, 0])
  })

  it('several solos play together', () => {
    expect(effectiveVolumes([1, 0.8, 1.5], [false, false, false], [true, true, false])).toEqual([1, 0.8, 0])
  })

  it('mute wins over solo on the same track', () => {
    expect(effectiveVolumes([1, 1], [true, false], [true, false])).toEqual([0, 0])
  })

  it('a track at 0 stays at 0 even when soloed', () => {
    expect(effectiveVolumes([0, 1], [false, false], [true, false])).toEqual([0, 0])
  })

  it('handles an empty clip', () => {
    expect(effectiveVolumes([], [], [])).toEqual([])
  })
})

describe('clampVolume', () => {
  it('keeps volumes inside 0..2', () => {
    expect(clampVolume(-1)).toBe(0)
    expect(clampVolume(1.3)).toBe(1.3)
    expect(clampVolume(5)).toBe(2)
  })
})
