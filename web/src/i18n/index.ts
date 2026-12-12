import { create } from 'zustand'
import { en, tr } from './dicts'
import type { Language } from '@/lib/types'

export type Key = keyof typeof en
export const dicts = { en, tr }

export function resolveLang(pref: Language | string, navigatorLang = navigator.language || 'en'): 'en' | 'tr' {
  if (pref === 'en' || pref === 'tr') return pref
  return navigatorLang.toLowerCase().startsWith('tr') ? 'tr' : 'en'
}

const useLang = create<{ lang: 'en' | 'tr' }>(() => ({ lang: 'en' }))

export function setLang(pref: Language | string) {
  const lang = resolveLang(pref)
  document.documentElement.lang = lang
  useLang.setState({ lang })
}

const lookup = (lang: 'en' | 'tr', key: string): string => (dicts[lang] as Record<string, string>)[key] ?? (en as Record<string, string>)[key] ?? key

/** Translate outside React (toasts, error messages). */
export const t = (key: Key | (string & {})): string => lookup(useLang.getState().lang, key)

/** Translate in a component: re-renders when the language changes. */
export function useT() {
  const lang = useLang((s) => s.lang)
  return (key: Key | (string & {})) => lookup(lang, key)
}

/** Message for an error coming back from the API (`err_<code>`), or the generic one. */
export function errorText(code: string | undefined): string {
  const k = `err_${code}`
  return k in en ? t(k) : t('err_generic')
}
