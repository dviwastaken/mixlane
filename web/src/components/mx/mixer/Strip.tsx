import { useStore } from '@/store'
import { usePlayer } from '@/hooks/use-player'
import { useT } from '@/i18n'
import { player } from '@/player/instance'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Fader, Scale } from './Fader'
import { Ladder } from './Ladder'
import { channelColor, type Orientation } from './fader-math'

const MIX: ('mix' | 'loaded')[] = ['mix', 'loaded']

function MuteSolo({ k, label, on, onClick }: { k: 'm' | 's'; label: string; on: boolean; onClick: () => void }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" data-k={k} aria-label={label} aria-pressed={on} onClick={onClick}>
          {k === 'm' ? 'M' : 'S'}
        </button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

interface StripProps {
  index: number
  name: string
  orientation: Orientation
  register: (el: HTMLDivElement | null) => void
}

/** One audio track of the clip: name tape, mute/solo, fader with its level ladder, and the value. */
export function Strip({ index: i, name, orientation, register }: StripProps) {
  const t = useT()
  const step = useStore((s) => s.settings?.steps.volume ?? 5)
  const percent = usePlayer((p) => Math.round((p.vols[i] ?? 1) * 100), MIX)
  const muted = usePlayer((p) => !!p.muted[i], MIX)
  const solo = usePlayer((p) => !!p.solo[i], MIX)
  const silent = usePlayer((p) => (p.effectiveVolumes()[i] ?? 1) === 0, MIX)

  return (
    <div className={`strip${silent ? ' dim' : ''}`} style={{ '--ch': channelColor(i) } as React.CSSProperties} data-track={i}>
      <div className="tag" title={name}>{name}</div>
      <div className="ms">
        <MuteSolo k="m" label={t('mute')} on={muted} onClick={() => player.setMuted(i, !muted)} />
        <MuteSolo k="s" label={t('solo')} on={solo} onClick={() => player.setSolo(i, !solo)} />
      </div>
      <div className="fz">
        {orientation === 'vertical' && <Scale />}
        <Fader value={percent} label={name} orientation={orientation} step={step} onChange={(v) => player.setVolume(i, v / 100)} />
        <Ladder register={register} />
      </div>
      <div className="val">{percent}</div>
    </div>
  )
}
