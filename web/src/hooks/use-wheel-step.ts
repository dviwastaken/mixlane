import { useEffect, type RefObject } from 'react'
import { useStore } from '@/store'

/**
 * Wheel over a control nudges its value by `step` instead of scrolling, when the user allows it
 * in settings. `apply(direction)` gets +1 (wheel up) or -1.
 */
export function useWheelStep(ref: RefObject<HTMLElement | null>, apply: (dir: 1 | -1) => void) {
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const on = (e: WheelEvent) => {
      if (!useStore.getState().settings?.wheelOnSliders) return
      e.preventDefault()
      apply(e.deltaY < 0 ? 1 : -1)
    }
    el.addEventListener('wheel', on, { passive: false })
    return () => el.removeEventListener('wheel', on)
  }, [ref, apply])
}
