import { useState } from 'react'
import { ListEnd, ListStart, Maximize, Minimize, Pause, Play, Repeat, SkipBack, SkipForward, Star } from 'lucide-react'
import { setRating, step, toggleFullscreen } from '@/app/controller'
import { usePlayer } from '@/hooks/use-player'
import { useT } from '@/i18n'
import { player } from '@/player/instance'
import { selectActiveTab, useStore } from '@/store'
import { useUi } from '@/store/ui'
import { cycleAutoplay } from '@core/playlist.js'
import type { AutoplayMode } from '@/lib/types'
import { Key } from './Key'
import { Knob } from './Knob'
import { SpeedPopover } from './SpeedPopover'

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
  const stepRating = useStore((s) => s.settings?.steps.rating ?? 1)
  const [live, setLive] = useState<number | null>(null)
  const shown = live ?? rating
  const Auto = AUTO_ICON[autoplay]

  return (
    <section className="flex h-full justify-between gap-3.5 overflow-hidden bg-gradient-to-b from-raised to-background to-30% px-3.5 py-3 shadow-[inset_0_1px_0_#ffffff12]">
      <div className="flex w-[232px] flex-none flex-col justify-center gap-2.5">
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

      <div className="flex w-[200px] flex-none items-center justify-end gap-3">
        <Knob label={t('rating')} value={shown} step={stepRating} disabled={!hasClip} onChange={setLive} onCommit={(v) => { void setRating(v).finally(() => setLive(null)) }} />
        <span className="flex items-center gap-1.5 text-2xl tabular-nums">
          <Star className="size-[18px] fill-led-amber text-led-amber" />
          {shown}
        </span>
      </div>
    </section>
  )
}
