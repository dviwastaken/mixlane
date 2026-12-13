import { useRef } from 'react'
import { ArrowDown, ArrowDownAZ, ArrowUp, Clock, FolderPlus, Search, Star, X } from 'lucide-react'
import { openFiles, removeRoot } from '@/app/controller'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Slider } from '@/components/ui/slider'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useWheelStep } from '@/hooks/use-wheel-step'
import { useT } from '@/i18n'
import { useStore } from '@/store'
import { baseName } from '@/store/tabs'
import type { SortKey } from '@/store/library'
import { Key } from './Key'

const SORTS: { key: SortKey; icon: typeof Clock; label: 'sortName' | 'sortDate' | 'sortRating' }[] = [
  { key: 'name', icon: ArrowDownAZ, label: 'sortName' },
  { key: 'chrono', icon: Clock, label: 'sortDate' },
  { key: 'rating', icon: Star, label: 'sortRating' },
]

/** Search, sort, minimum rating and the library folders. */
export function LibraryTools() {
  const t = useT()
  const view = useStore((s) => s.view)
  const setView = useStore((s) => s.setView)
  const roots = useStore((s) => s.settings?.roots)
  const stepRating = useStore((s) => s.settings?.steps.rating ?? 1)
  const rating = useRef<HTMLDivElement>(null)
  useWheelStep(rating, (dir) => setView({ minRating: Math.max(0, Math.min(10, view.minRating + dir * stepRating)) }))

  return (
    <div className="flex flex-none flex-col gap-2 border-b border-black p-2.5 shadow-[0_1px_0_#ffffff0a]">
      <label className="well flex h-8 items-center gap-2 rounded-md px-2.5 text-muted-foreground focus-within:outline-2 focus-within:outline-cap">
        <Search className="size-4 flex-none" />
        <input
          type="search"
          aria-label={t('search')}
          value={view.text}
          onChange={(e) => setView({ text: e.target.value })}
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent text-foreground outline-none [&::-webkit-search-cancel-button]:hidden"
        />
      </label>

      <div className="flex flex-wrap items-center gap-1.5">
        {SORTS.map(({ key, icon: Icon, label }) => (
          <Key key={key} size="sm" tip={t(label)} on={view.sort === key} onClick={() => setView({ sort: key })}>
            <Icon />
          </Key>
        ))}
        <Key size="sm" tip={t('order')} onClick={() => setView({ dir: view.dir === 1 ? -1 : 1 })}>
          {view.dir === 1 ? <ArrowUp /> : <ArrowDown />}
        </Key>
        <Popover>
          <PopoverTrigger asChild>
            <Key size="sm" tip={`${t('rating')} ≥ ${view.minRating}`} on={view.minRating > 0} className="ml-auto">
              <Star className={view.minRating > 0 ? 'fill-led-amber text-led-amber' : ''} />
              {view.minRating > 0 && <span className="tabular-nums">{view.minRating}</span>}
            </Key>
          </PopoverTrigger>
          <PopoverContent side="bottom" align="end" className="w-52 px-3.5 py-3">
            <div ref={rating} className="flex items-center gap-2.5">
              <Star className="size-4 flex-none fill-led-amber text-led-amber" />
              <Slider min={0} max={10} step={1} value={[view.minRating]} onValueChange={([v]) => setView({ minRating: v })} aria-label={`${t('rating')} ≥`} />
              <output className="w-4 text-right tabular-nums">{view.minRating}</output>
            </div>
          </PopoverContent>
        </Popover>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {roots?.map((r) => (
          <span key={r} title={r} className="flex h-6 max-w-full items-center gap-1 rounded-full bg-key pr-1 pl-2.5 text-[13px]">
            <span className="max-w-[150px] truncate">{baseName(r) || r}</span>
            <button type="button" aria-label={`${t('removeFolder')} ${baseName(r) || r}`} onClick={() => void removeRoot(r)} className="grid size-[18px] place-items-center rounded-full text-muted-foreground hover:bg-white/10 hover:text-foreground">
              <X className="size-3" />
            </button>
          </span>
        ))}
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button" aria-label={t('openFiles')} onClick={() => void openFiles()} className="grid h-6 w-7 place-items-center rounded-full bg-key text-muted-foreground hover:text-foreground">
              <FolderPlus className="size-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent>{t('openFiles')}</TooltipContent>
        </Tooltip>
      </div>
    </div>
  )
}
