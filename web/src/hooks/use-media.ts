import { useSyncExternalStore } from 'react'

/** True while the CSS media query matches (always false where matchMedia does not exist, e.g. tests). */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia?.(query)
      m?.addEventListener('change', cb)
      return () => m?.removeEventListener('change', cb)
    },
    () => window.matchMedia?.(query).matches ?? false,
  )
}

/** Below this window width the library floats over the picture instead of taking its own column. */
export const NARROW_QUERY = '(max-width: 899px)'
export const isNarrow = () => window.matchMedia?.(NARROW_QUERY).matches ?? false
