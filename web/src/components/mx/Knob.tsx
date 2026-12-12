import { useEffect, useRef, type PointerEvent } from 'react'
import { useWheelStep } from '@/hooks/use-wheel-step'

interface KnobProps {
  value: number
  max?: number
  label: string
  /** wheel step */
  step?: number
  /** live value while dragging */
  onChange: (v: number) => void
  /** final value, once the gesture is over */
  onCommit: (v: number) => void
  disabled?: boolean
}

/** Rotary control: drag up/down, arrow keys or wheel. */
export function Knob({ value, max = 10, label, step = 1, onChange, onCommit, disabled }: KnobProps) {
  const ref = useRef<HTMLDivElement>(null)
  const drag = useRef<{ y: number; v: number; last: number } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const clamp = (v: number) => Math.max(0, Math.min(max, Math.round(v)))

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), [])

  const nudge = (delta: number) => {
    const v = clamp(value + delta)
    onChange(v)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => onCommit(v), 350) // a burst of wheel ticks saves once
  }
  useWheelStep(ref, (dir) => !disabled && nudge(dir * step))

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { y: e.clientY, v: value, last: value }
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    d.last = clamp(d.v + (d.y - e.clientY) / 12)
    onChange(d.last)
  }
  const up = () => {
    const d = drag.current
    drag.current = null
    if (d && d.last !== d.v) onCommit(d.last)
  }

  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-disabled={disabled}
      className={`knob ${disabled ? 'opacity-40' : ''}`}
      style={{ '--r': value / max } as React.CSSProperties}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onKeyDown={(e) => {
        if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); nudge(1) }
        if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); nudge(-1) }
      }}
    >
      <i />
    </div>
  )
}
