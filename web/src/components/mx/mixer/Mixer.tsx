import { useEffect, useRef } from 'react'
import { useT } from '@/i18n'
import { player } from '@/player/instance'
import { selectActiveTab, useStore } from '@/store'
import { follow, litSegments, peakToNorm, segmentKind, SEGMENTS } from './meter'
import { trackName, type Orientation } from './fader-math'
import { Strip } from './Strip'

function paint(el: HTMLElement, lit: number) {
  if (el.dataset.lit === String(lit)) return
  el.dataset.lit = String(lit)
  for (let k = 0; k < SEGMENTS; k++) {
    const kind = segmentKind(k)
    el.children[k].className = k < lit ? `on${kind === 'g' ? '' : ' ' + kind}` : ''
  }
}

/** All channel strips of the open clip. One animation loop reads every analyser and lights the ladders. */
export function Mixer({ orientation }: { orientation: Orientation }) {
  const t = useT()
  const audio = useStore((s) => selectActiveTab(s)?.media?.audio)
  const ladders = useRef<(HTMLDivElement | null)[]>([])
  const count = audio?.length ?? 0

  useEffect(() => {
    if (!count) return
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    const levels = new Array<number>(count).fill(0)
    let raf = 0
    const tick = () => {
      raf = 0
      let alive = false
      for (let i = 0; i < count; i++) {
        levels[i] = follow(levels[i], peakToNorm(player.level(i)), reduced)
        const lit = litSegments(levels[i])
        if (lit > 0) alive = true
        const el = ladders.current[i]
        if (el) paint(el, lit)
      }
      if (player.playing || alive) raf = requestAnimationFrame(tick)
    }
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(tick)
    }
    const offs = [player.on('state', kick), player.on('loaded', kick), player.on('mix', kick)]
    kick()
    return () => {
      offs.forEach((off) => off())
      cancelAnimationFrame(raf)
    }
  }, [count])

  if (!audio?.length) return null
  return (
    <div className="strips" role="group" aria-label={t('mixer')}>
      {audio.map((a, i) => (
        <Strip key={i} index={i} name={trackName(a, i, t('track'), { system: t('systemSound'), mic: t('microphone') })} orientation={orientation} register={(el) => (ladders.current[i] = el)} />
      ))}
    </div>
  )
}
