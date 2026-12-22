import { AMBER_AT, FLOOR_DB, RED_AT, SEGMENTS, follow, litSegments, peakToNorm, segmentKind } from './meter'

describe('peakToNorm', () => {
  it('silence and nonsense are 0', () => {
    expect(peakToNorm(0)).toBe(0)
    expect(peakToNorm(-1)).toBe(0)
    expect(peakToNorm(NaN)).toBe(0)
  })
  it('full scale is 1 and anything louder stays at 1', () => {
    expect(peakToNorm(1)).toBe(1)
    expect(peakToNorm(1.9)).toBe(1)
  })
  it('the floor and below read 0', () => {
    expect(peakToNorm(10 ** (FLOOR_DB / 20))).toBeCloseTo(0, 10)
    expect(peakToNorm(1e-6)).toBe(0)
  })
  it('is a dB scale: half amplitude (-6 dB) sits at 87.5 %', () => {
    expect(peakToNorm(0.5)).toBeCloseTo(0.875, 2)
  })
})

describe('segments', () => {
  it('maps 0..1 onto 0..20 lit segments', () => {
    expect(litSegments(0)).toBe(0)
    expect(litSegments(1)).toBe(SEGMENTS)
    expect(litSegments(0.5)).toBe(10)
    expect(litSegments(7)).toBe(SEGMENTS)
  })
  it('green, then amber from 14, red from 17', () => {
    expect(segmentKind(0)).toBe('g')
    expect(segmentKind(AMBER_AT - 1)).toBe('g')
    expect(segmentKind(AMBER_AT)).toBe('a')
    expect(segmentKind(RED_AT - 1)).toBe('a')
    expect(segmentKind(RED_AT)).toBe('r')
    expect(segmentKind(SEGMENTS - 1)).toBe('r')
  })
})

describe('follow', () => {
  it('rises fast and falls slower', () => {
    expect(follow(0, 1)).toBeCloseTo(0.55)
    expect(follow(1, 0)).toBeCloseTo(0.88)
  })
  it('reaches the target in steps and never overshoots', () => {
    let v = 0
    for (let i = 0; i < 40; i++) v = follow(v, 0.6)
    expect(v).toBeCloseTo(0.6, 3)
    expect(v).toBeLessThanOrEqual(0.6)
  })
  it('one long step moves as far as the short ones it stands for', () => {
    expect(follow(1, 0, false, 2)).toBeCloseTo(follow(follow(1, 0), 0))
    expect(follow(0, 1, false, 3)).toBeCloseTo(follow(follow(follow(0, 1), 1), 1))
  })
  it('reduced motion jumps straight to the target', () => {
    expect(follow(0.9, 0.1, true)).toBe(0.1)
  })
})
