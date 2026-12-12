import { useRef } from 'react'
import { Gauge } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Slider } from '@/components/ui/slider'
import { usePlayer } from '@/hooks/use-player'
import { useWheelStep } from '@/hooks/use-wheel-step'
import { useT } from '@/i18n'
import { player } from '@/player/instance'
import { Key } from './Key'

export function SpeedPopover() {
  const t = useT()
  const rate = usePlayer((p) => p.rate, ['rate'])
  const box = useRef<HTMLDivElement>(null)
  useWheelStep(box, (dir) => player.setRate(player.rate + dir * 0.05))
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Key size="sm" wide tip={t('speed')}>
          <Gauge />
          <span className="tabular-nums">{+rate.toFixed(2)}×</span>
        </Key>
      </PopoverTrigger>
      <PopoverContent side="top" className="w-56 px-3.5 pt-3 pb-2">
        <div ref={box}>
          <Slider min={25} max={300} step={5} value={[Math.round(rate * 100)]} onValueChange={([v]) => player.setRate(v / 100)} aria-label={t('speed')} />
          <div className="mt-1 flex justify-between text-[11px] text-muted-foreground tabular-nums">
            <span>.25</span><span>1</span><span>2</span><span>3</span>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
