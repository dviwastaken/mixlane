import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { usePlayer } from '@/hooks/use-player'
import { useWheelStep } from '@/hooks/use-wheel-step'
import { useT } from '@/i18n'
import { player } from '@/player/instance'
import { selectActiveTab, useStore } from '@/store'
import { useUi } from '@/store/ui'
import { formatClock } from '@core/time.js'

/** Time readout and the playhead: drag, click, arrow keys or wheel to seek; in/out marks show as a range. */
export function Tape() {
  const t = useT()
  const track = useRef<HTMLDivElement>(null)
  const time = usePlayer((p) => p.time, ['time', 'loaded', 'state'])
  const dur = usePlayer((p) => p.duration, ['time', 'loaded'])
  const remaining = useUi((s) => s.remainingMode)
  const toggleRemaining = useUi((s) => s.toggleRemaining)
  const tab = useStore(selectActiveTab)
  const stepS = useStore((s) => s.settings?.steps.progress ?? 5)
  const dragging = useRef(false)

  const seekTo = (e: { clientX: number }) => {
    const r = track.current!.getBoundingClientRect()
    if (dur) player.seek(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * dur)
  }
  useWheelStep(track, (dir) => player.seek(player.time + dir * stepS))

  const pct = dur ? (time / dur) * 100 : 0
  const mark = (v: number | null | undefined) => (v != null && dur ? (v / dur) * 100 : null)
  const a = mark(tab?.markIn)
  const b = mark(tab?.markOut)

  return (
    <div className="flex h-[38px] flex-none items-center gap-3.5 border-y border-black bg-well px-4 tabular-nums">
      <span className="w-[52px] text-[15px]">{formatClock(time)}</span>
      <div
        ref={track}
        role="slider"
        tabIndex={dur ? 0 : -1}
        aria-label={t('remaining')}
        aria-valuemin={0}
        aria-valuemax={Math.round(dur)}
        aria-valuenow={Math.round(time)}
        aria-valuetext={formatClock(time)}
        className="relative h-6 flex-1 cursor-pointer touch-none"
        onPointerDown={(e: PointerEvent) => {
          if (!dur) return
          e.currentTarget.setPointerCapture(e.pointerId)
          dragging.current = true
          seekTo(e)
        }}
        onPointerMove={(e) => dragging.current && seekTo(e)}
        onPointerUp={() => (dragging.current = false)}
        onKeyDown={(e: KeyboardEvent) => {
          if (e.key === 'ArrowRight') player.seek(player.time + stepS)
          else if (e.key === 'ArrowLeft') player.seek(player.time - stepS)
          else if (e.key === 'Home') player.seek(0)
          else if (e.key === 'End') player.seek(dur)
          else return
          e.preventDefault()
        }}
      >
        <div className="absolute inset-x-0 top-2.5 h-1 rounded-sm bg-[#07090a] shadow-[0_1px_0_#ffffff12]" />
        {a != null && b != null && <div className="absolute top-1.5 h-3 border-x-2 border-led-amber bg-led-amber/15" style={{ left: `${Math.min(a, b)}%`, width: `${Math.abs(b - a)}%` }} />}
        {a != null && b == null && <i className="absolute top-1.5 h-3 w-0.5 bg-led-amber" style={{ left: `${a}%` }} />}
        {b != null && a == null && <i className="absolute top-1.5 h-3 w-0.5 bg-led-amber" style={{ left: `${b}%` }} />}
        <div className="absolute top-2.5 left-0 h-1 rounded-sm bg-dim" style={{ width: `${pct}%` }} />
        <div className="cap-grad absolute top-0.5 h-5 w-3 -translate-x-1/2 rounded-[3px] shadow-[0_2px_5px_#000b]" style={{ left: `${pct}%` }} />
      </div>
      <button type="button" aria-label={t('remaining')} onClick={toggleRemaining} className="w-[52px] text-right text-[15px] text-muted-foreground hover:text-foreground">
        {remaining ? `-${formatClock(Math.max(0, dur - time))}` : formatClock(dur)}
      </button>
    </div>
  )
}
