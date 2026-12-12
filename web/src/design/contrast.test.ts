/// <reference types="node" />
import { readFileSync } from 'node:fs'

const css = readFileSync('src/index.css', 'utf8') // vitest runs from web/

/** WCAG contrast of the palette in index.css, so a colour tweak cannot quietly make text unreadable. */
const token = (name: string): string => {
  const m = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(css)
  if (!m) throw new Error(`token --${name} not found`)
  return m[1]
}

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const TEXT = 4.5
const UI = 3

describe('text on the surfaces it sits on (4.5:1)', () => {
  const surfaces = ['graphite', 'well', 'raised', 'key']
  it.each(surfaces)('silk on %s', (s) => expect(ratio(token('silk'), token(s))).toBeGreaterThanOrEqual(TEXT))
  it.each(surfaces)('dim on %s', (s) => expect(ratio(token('dim'), token(s))).toBeGreaterThanOrEqual(TEXT))
  it.each(['graphite', 'well', 'raised'])('danger text on %s', (s) => expect(ratio(token('danger'), token(s))).toBeGreaterThanOrEqual(TEXT))
  it.each(['graphite', 'well'])('amber on %s', (s) => expect(ratio(token('led-amber'), token(s))).toBeGreaterThanOrEqual(TEXT))
  it('white on the solid danger button', () => expect(ratio('#ffffff', token('danger-solid'))).toBeGreaterThanOrEqual(TEXT))
  it.each([1, 2, 3, 4, 5, 6])('dark label on channel colour %i', (i) => expect(ratio('#101315', token(`ch-${i}`))).toBeGreaterThanOrEqual(TEXT))
  it('dark text on the cap (primary buttons)', () => expect(ratio('#15181a', token('cap'))).toBeGreaterThanOrEqual(TEXT))
})

describe('non-text parts (3:1)', () => {
  it('the focus ring (cap) against every surface', () => {
    for (const s of ['graphite', 'well', 'raised', 'key']) expect(ratio(token('cap'), token(s))).toBeGreaterThanOrEqual(UI)
  })
  it('signal LEDs against the well they sit in', () => {
    for (const l of ['led-green', 'led-amber', 'led-red']) expect(ratio(token(l), token('well'))).toBeGreaterThanOrEqual(UI)
  })
  it('channel colours against the well', () => {
    for (let i = 1; i <= 6; i++) expect(ratio(token(`ch-${i}`), token('well'))).toBeGreaterThanOrEqual(UI)
  })
})

describe('accessibility rules that live in the stylesheet', () => {
  it('every focusable thing gets a visible focus ring in the cap colour', () => {
    expect(css).toMatch(/:focus-visible\s*\{\s*outline:\s*2px solid var\(--cap\)/)
  })
  it('reduced motion switches animations and transitions off', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*animation-duration: 0\.01ms !important[\s\S]*transition-duration: 0\.01ms !important/)
  })
})
