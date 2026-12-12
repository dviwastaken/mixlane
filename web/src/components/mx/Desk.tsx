import { useEffect, useRef, useState } from 'react'
import { Download, ListEnd, ListStart, Maximize, Minimize, Pause, Play, Repeat, SkipBack, SkipForward, Star } from 'lucide-react'
import { setRating, step, toggleFullscreen } from '@/app/controller'
import { usePlayer } from '@/hooks/use-player'
import { useT } from '@/i18n'
import { player } from '@/player/instance'
import { selectActiveTab, useStore } from '@/store'
import { useUi } from '@/store/ui'
import { cycleAutoplay } from '@core/playlist.js'
import type { AutoplayMode } from '@/lib/types'
import { Key } from './Key'
import { Mixer } from './mixer/Mixer'
import { Knob } from './Knob'
import { SpeedPopover } from './SpeedPopover'

/** Below this height the desk cannot fit vertical faders: switch to one horizontal row per channel. */
export const COMPACT_BELOW = 232

const AUTO_ICON = { off: Repeat, forward: ListEnd, backward: ListStart } as const

/** The mixing desk: transport keys on the left, rating on the right. */
export function Desk() {
  const t = useT()
  const hasClip = useStore((s) => !!selectActiveTab(s)?.media)
  const rating = useStore((s) => selectActiveTab(s)?.rating ?? 0)
  const autoplay = useStore((s) => s.settings?.autoplay ?? 'off') as AutoplayMode
  const saveSettings = useStore((s) => s.saveSettings)
  const playing = usePlayer((p) => p.playing, ['state'])
  const fullscreen = useUi((s) => s.fullscreen)
  const setExportOpen = useUi((s) => s.setExportOpen)
  const stepRating = useStore((s) => s.settings?.steps.rating ?? 1)
  const [live, setLive] = useState<number | null>(null)
  const root = useRef<HTMLElement>(null)
  const [compact, setCompact] = useState(false)

  useEffect(() => {
    const el = root.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setCompact(el.clientHeight < COMPACT_BELOW))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const shown = live ?? rating
  const Auto = AUTO_ICON[autoplay]

  return (
    <section ref={root} data-mode={compact ? 'compact' : 'full'} className="desk flex h-full justify-between gap-3.5 overflow-hidden bg-gradient-to-b from-raised to-background to-30% px-3.5 py-3 shadow-[inset_0_1px_0_#ffffff12]">
      <div className="desk-sec">
        <div className="flex gap-2">
          <Key tip={t('prev')} disabled={!hasClip} onClick={() => step('backward')}><SkipBack /></Key>
          <Key tip={t('play')} wide led on={playing} disabled={!hasClip} onClick={() => void player.toggle()}>
            {playing ? <Pause /> : <Play />}
          </Key>
          <Key tip={t('next')} disabled={!hasClip} onClick={() => step('forward')}><SkipForward /></Key>
        </div>
        <div className="flex gap-2">
          <Key size="sm" led tip={t(`auto_${autoplay}`)} on={autoplay !== 'off'} onClick={() => void saveSettings({ autoplay: cycleAutoplay(autoplay) })}>
            <Auto />
          </Key>
          <SpeedPopover />
          <Key size="sm" tip={t('fullscreen')} onClick={toggleFullscreen}>{fullscreen ? <Minimize /> : <Maximize />}</Key>
        </div>
      </div>

      <div className="desk-mid">
        <Mixer orientation={compact ? 'horizontal' : 'vertical'} />
      </div>

      <div className="desk-master">
        <div className="flex items-center gap-3">
        <Knob label={t('rating')} value={shown} step={stepRating} disabled={!hasClip} onChange={setLive} onCommit={(v) => { void setRating(v).finally(() => setLive(null)) }} />
        <span className="flex items-center gap-1.5 text-2xl tabular-nums">
          <Star className="size-[18px] fill-led-amber text-led-amber" />
          {shown}
        </span>
        </div>
        <Key light tip={t('export')} disabled={!hasClip} onClick={() => setExportOpen(true)}><Download /></Key>
      </div>
    </section>
  )
}
