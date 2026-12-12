import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { useWheelStep } from '@/hooks/use-wheel-step'
import { clampPercent, MAX_PERCENT, UNITY, valueFromKey, valueFromPointer, type Orientation } from './fader-math'

interface FaderProps {
  /** 0..200 (percent of the track's own volume) */
  value: number
  label: string
  /** vertical on the desk, horizontal when the desk is short */
  orientation: Orientation
  /** keyboard and wheel step in percent */
  step: number
  onChange: (percent: number) => void
}

/** A channel fader: drag, arrow/page keys, wheel; double click returns to 100 %. */
export function Fader({ value, label, orientation, step, onChange }: FaderProps) {
  const ref = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  useWheelStep(ref, (dir) => onChange(clampPercent(value + dir * step)))

  const at = (e: PointerEvent) => onChange(valueFromPointer(orientation, ref.current!.getBoundingClientRect(), { x: e.clientX, y: e.clientY }))

  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-orientation={orientation}
      aria-valuemin={0}
      aria-valuemax={MAX_PERCENT}
      aria-valuenow={value}
      aria-valuetext={`${value}%`}
      className="fader"
      style={{ '--p': value / MAX_PERCENT } as React.CSSProperties}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        dragging.current = true
        at(e)
      }}
      onPointerMove={(e) => dragging.current && at(e)}
      onPointerUp={() => (dragging.current = false)}
      onDoubleClick={() => onChange(UNITY)}
      onKeyDown={(e: KeyboardEvent) => {
        const v = valueFromKey(e.key, value, step)
        if (v === null) return
        e.preventDefault()
        onChange(v)
      }}
    >
      <div className="slot" />
      <div className="fcap" />
    </div>
  )
}

/** Tick marks beside a vertical fader; 100 % (unity) is drawn longer and brighter. */
export function Scale() {
  return (
    <div className="scale" aria-hidden>
      {[200, 150, 100, 50, 0].map((v) => (
        <span key={v} className={v === UNITY ? 'u' : ''} style={{ '--k': v / MAX_PERCENT } as React.CSSProperties}>
          {v === 200 || v === UNITY || v === 0 ? v : ''}
        </span>
      ))}
    </div>
  )
}
