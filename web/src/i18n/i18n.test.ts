import { en, tr } from './dicts'
import { errorText, resolveLang, setLang, t } from './index'

it('en and tr define exactly the same keys', () => {
  expect(Object.keys(tr).sort()).toEqual(Object.keys(en).sort())
})

it('every entry is a non-empty string', () => {
  for (const d of [en, tr]) for (const [k, v] of Object.entries(d)) expect(typeof v === 'string' && v.length > 0, k).toBe(true)
})

it('resolves auto from the browser language', () => {
  expect(resolveLang('auto', 'tr-TR')).toBe('tr')
  expect(resolveLang('auto', 'de-DE')).toBe('en')
  expect(resolveLang('en', 'tr-TR')).toBe('en')
})

it('translates after setLang and falls back to the key', () => {
  setLang('tr')
  expect(t('library')).toBe('Kitaplık')
  expect(document.documentElement.lang).toBe('tr')
  setLang('en')
  expect(t('library')).toBe('Library')
  expect(t('nope-key')).toBe('nope-key')
})

it('maps API error codes to messages, unknown codes to the generic one', () => {
  setLang('en')
  expect(errorText('ffmpeg-failed')).toBe('ffmpeg failed.')
  expect(errorText('who-knows')).toBe('Something went wrong.')
  expect(errorText(undefined)).toBe('Something went wrong.')
})
