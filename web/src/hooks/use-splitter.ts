import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { persist } from '@/store/ui'

export interface SplitterOptions {
  /** persistence key and aria label */
  id: string
  def: number
  min: number
  /** upper bound in px, computed when used (it depends on the window) */
  max: () => number
  axis: 'x' | 'y'
  /** pane size in px for a pointer position */
  fromPointer: (e: { clientX: number; clientY: number }) => number
  /** below this the pane collapses (null = never) */
  snap?: number | null
  onCollapse?: (collapsed: boolean) => void
}

const load = (id: string, d: number) => {
  try {
    const v = Number(JSON.parse(localStorage.getItem(`mx.${id}`) ?? 'null'))
    return Number.isFinite(v) && v > 0 ? v : d
  } catch {
    return d
  }
}

/**
 * Drag, keyboard (arrows 16 px, Shift 48 px) and double-click-to-reset for one resizable pane.
 * The size is remembered between launches.
 */
export function useSplitter(o: SplitterOptions) {
  const [size, setSize] = useState(() => Math.min(Math.max(load(o.id, o.def), o.min), Math.max(o.min, o.max())))
  const [drag, setDrag] = useState(false)
  const opts = useRef(o)
  opts.current = o

  const set = useCallback((v: number) => {
    const { min, max, id } = opts.current
    const next = Math.round(Math.min(Math.max(v, min), Math.max(min, max())))
    setSize(next)
    persist(id, next)
  }, [])

  // the window can be smaller than when the size was saved (checked once the layout exists, and on every resize)
  useEffect(() => {
    const on = () => setSize((s) => Math.min(s, Math.max(opts.current.min, opts.current.max())))
    on()
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])

  const reset = useCallback(() => {
    opts.current.onCollapse?.(false)
    set(opts.current.def)
  }, [set])

  const handle = {
    role: 'separator' as const,
    'aria-orientation': (o.axis === 'x' ? 'vertical' : 'horizontal') as 'vertical' | 'horizontal',
    'aria-valuenow': size,
    'aria-valuemin': o.min,
    tabIndex: 0,
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId)
      setDrag(true)
      document.body.classList.add('dragging', opts.current.axis === 'x' ? 'v' : 'h')
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      if (!drag) return
      const px = opts.current.fromPointer(e)
      const snap = opts.current.snap
      if (snap != null && px < snap) opts.current.onCollapse?.(true)
      else {
        opts.current.onCollapse?.(false)
        set(px)
      }
    },
    onPointerUp: () => {
      setDrag(false)
      document.body.classList.remove('dragging', 'v', 'h')
    },
    onDoubleClick: reset,
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      const dir = { ArrowLeft: -1, ArrowUp: 1, ArrowRight: 1, ArrowDown: -1 }[e.key]
      // right grows the library, up grows the desk
      if (dir) {
        e.preventDefault()
        set(size + dir * (e.shiftKey ? 48 : 16))
      } else if (e.key === 'Home') reset()
    },
  }
  return { size, drag, set, reset, handle }
}
