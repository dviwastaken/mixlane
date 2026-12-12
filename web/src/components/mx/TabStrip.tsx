import { useState, type KeyboardEvent } from 'react'
import { X } from 'lucide-react'
import { activate, closeTab, openFiles } from '@/app/controller'
import { useT } from '@/i18n'
import { cn } from '@/lib/utils'
import { useStore } from '@/store'

/** Open clips as tabs: drag to reorder, middle-click to close, double-click the empty strip to open files. */
export function TabStrip() {
  const t = useT()
  const tabs = useStore((s) => s.tabs)
  const activeId = useStore((s) => s.activeId)
  const moveTab = useStore((s) => s.moveTab)
  const [over, setOver] = useState<number | null>(null)

  const key = (e: KeyboardEvent, id: number, i: number) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); void activate(id) }
    else if (e.key === 'Delete') closeTab(id)
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const n = tabs[i + (e.key === 'ArrowRight' ? 1 : -1)]
      if (n) (e.currentTarget.parentElement?.children[tabs.indexOf(n)] as HTMLElement | undefined)?.focus()
    }
  }

  return (
    <div
      role="tablist"
      className="flex min-w-0 flex-1 items-end gap-[3px] self-stretch overflow-x-auto [scrollbar-width:none]"
      onDoubleClick={(e) => e.target === e.currentTarget && void openFiles()}
    >
      {tabs.map((tab, i) => {
        const active = tab.id === activeId
        return (
          <div
            key={tab.id}
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            title={tab.path ?? ''}
            draggable
            onClick={() => void activate(tab.id)}
            onAuxClick={(e) => e.button === 1 && closeTab(tab.id)}
            onKeyDown={(e) => key(e, tab.id, i)}
            onDragStart={(e) => e.dataTransfer.setData('text/x-mixlane-tab', String(tab.id))}
            onDragOver={(e) => { if (e.dataTransfer.types.includes('text/x-mixlane-tab')) { e.preventDefault(); setOver(tab.id) } }}
            onDragLeave={() => setOver(null)}
            onDrop={(e) => {
              e.preventDefault()
              setOver(null)
              const from = Number(e.dataTransfer.getData('text/x-mixlane-tab'))
              if (from) moveTab(from, tab.id)
            }}
            className={cn(
              'flex max-w-56 shrink-0 cursor-pointer items-center gap-2 rounded-t-md border border-b-0 border-black/60 pr-1.5 pl-3 whitespace-nowrap',
              active ? 'h-[34px] border-border bg-background text-foreground shadow-[inset_0_2px_0_var(--cap)]' : 'h-[30px] bg-[#1b1f22] text-muted-foreground',
              over === tab.id && 'outline-1 outline-dashed outline-cap',
            )}
          >
            <span className="truncate">{tab.name || t('newTab')}</span>
            <button
              type="button"
              tabIndex={-1}
              aria-label={t('closeTab')}
              className="grid size-5 place-items-center rounded-sm hover:bg-white/10"
              onClick={(e) => { e.stopPropagation(); closeTab(tab.id) }}
            >
              <X className="size-3" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
