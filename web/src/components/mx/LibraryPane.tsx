import { Star } from 'lucide-react'
import { openPath } from '@/app/controller'
import { cn } from '@/lib/utils'
import { selectActiveTab, useStore, useVisibleGroups } from '@/store'

/** The clips of every library folder; click opens in this tab, Ctrl/middle/double click in a new one. */
export function LibraryPane() {
  const groups = useVisibleGroups()
  const current = useStore((s) => selectActiveTab(s)?.path)
  return (
    <nav aria-label="Library" className="h-full min-w-[190px] overflow-y-auto bg-background px-1.5 py-2 [scrollbar-color:#3a4247_transparent] [scrollbar-width:thin]">
      {groups.map((g) => (
        <section key={g.title}>
          <h2 className="px-2 pt-2.5 pb-1 text-[13px] font-normal text-muted-foreground">{g.title}</h2>
          {g.clips.map((c) => (
            <button
              key={c.path}
              type="button"
              title={c.path}
              onClick={(e) => void openPath(c.path, { newTab: e.ctrlKey || e.metaKey })}
              onAuxClick={(e) => e.button === 1 && void openPath(c.path, { newTab: true })}
              onDoubleClick={() => void openPath(c.path, { newTab: true })}
              className={cn(
                'flex h-8 w-full items-center gap-2 rounded-md px-2 text-left hover:bg-white/5',
                c.path === current && 'well text-white',
              )}
            >
              <span className="min-w-0 flex-1 truncate">{c.name}</span>
              {c.rating > 0 && (
                <span className="flex items-center gap-0.5 text-[13px] text-led-amber">
                  <Star className="size-3 fill-current" />
                  {c.rating}
                </span>
              )}
            </button>
          ))}
        </section>
      ))}
    </nav>
  )
}
