import { memo, useState } from 'react'
import { ExternalLink, FilterX, FolderPlus, FolderSearch, Plus, SearchX, Star, Trash2 } from 'lucide-react'
import { deleteClip, openFiles, openPath, revealClip } from '@/app/controller'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger } from '@/components/ui/context-menu'
import { useT } from '@/i18n'
import type { Clip } from '@/lib/types'
import { cn } from '@/lib/utils'
import { selectActiveTab, useStore, useVisibleGroups } from '@/store'
import { Key } from './Key'
import { LibraryTools } from './LibraryTools'

/** Memoised: opening a clip redraws two rows, not the whole library. */
const ClipRow = memo(function ClipRow({ clip, active, onDelete }: { clip: Clip; active: boolean; onDelete: (c: Clip) => void }) {
  const t = useT()
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div className={cn('group relative flex h-8 items-center rounded-md hover:bg-white/5 focus-within:bg-white/5', active && 'well text-white')}>
          <button
            type="button"
            title={clip.path}
            aria-current={active || undefined}
            onClick={(e) => void openPath(clip.path, { newTab: e.ctrlKey || e.metaKey })}
            onAuxClick={(e) => e.button === 1 && void openPath(clip.path, { newTab: true })}
            onDoubleClick={() => void openPath(clip.path, { newTab: true })}
            className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-left"
          >
            <span className="min-w-0 flex-1 truncate">{clip.name}</span>
            {clip.rating > 0 && (
              <span className="flex items-center gap-0.5 text-[13px] text-led-amber group-focus-within:hidden group-hover:hidden">
                <Star className="size-3 fill-current" />
                {clip.rating}
              </span>
            )}
          </button>
          <span className="absolute right-1 hidden items-center gap-0.5 group-focus-within:flex group-hover:flex">
            <button type="button" aria-label={t('reveal')} title={t('reveal')} onClick={() => void revealClip(clip.path)} className="grid size-6 place-items-center rounded-sm bg-background/80 hover:bg-white/10">
              <FolderSearch className="size-3.5" />
            </button>
            <button type="button" aria-label={t('delete')} title={t('delete')} onClick={() => onDelete(clip)} className="grid size-6 place-items-center rounded-sm bg-background/80 hover:bg-white/10">
              <Trash2 className="size-3.5" />
            </button>
          </span>
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem onSelect={() => void openPath(clip.path)}><ExternalLink />{t('open')}</ContextMenuItem>
        <ContextMenuItem onSelect={() => void openPath(clip.path, { newTab: true })}><Plus />{t('newTab')}</ContextMenuItem>
        <ContextMenuItem onSelect={() => void revealClip(clip.path)}><FolderSearch />{t('reveal')}</ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem variant="destructive" onSelect={() => onDelete(clip)}><Trash2 />{t('delete')}</ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
})

/** The clips of every library folder, with search, sort, rating filter and per-clip actions. */
export function LibraryPane() {
  const t = useT()
  const groups = useVisibleGroups()
  const current = useStore((s) => selectActiveTab(s)?.path)
  const hasClips = useStore((s) => s.clips.length > 0)
  const setView = useStore((s) => s.setView)
  const [pending, setPending] = useState<Clip | null>(null)

  return (
    <nav aria-label={t('library')} className="flex h-full min-w-[190px] flex-col bg-background">
      <LibraryTools />
      <div className="min-h-0 flex-1 overflow-y-auto px-1.5 py-1 [scrollbar-color:#3a4247_transparent] [scrollbar-width:thin]">
        {groups.map((g) => (
          <section key={`${g.clips[0]?.root}|${g.title}`} className="[contain-intrinsic-size:auto_120px] [content-visibility:auto]">
            <h2 className="px-2 pt-2.5 pb-1 text-[13px] font-normal text-muted-foreground">{g.title}</h2>
            {g.clips.map((c) => (
              <ClipRow key={c.path} clip={c} active={c.path === current} onDelete={setPending} />
            ))}
          </section>
        ))}
        {groups.length === 0 && (
          <div className="grid h-40 place-items-center">
            {hasClips ? (
              <div className="flex flex-col items-center gap-3 text-muted-foreground">
                <SearchX className="size-8 opacity-60" />
                <Key size="sm" tip={t('clearFilters')} onClick={() => setView({ text: '', minRating: 0 })}><FilterX /></Key>
              </div>
            ) : (
              <Key tip={t('openFiles')} onClick={() => void openFiles()}><FolderPlus /></Key>
            )}
          </div>
        )}
      </div>

      <AlertDialog open={!!pending} onOpenChange={(o) => !o && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('confirmDelete')}</AlertDialogTitle>
            <AlertDialogDescription className="break-all">{pending?.name}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction className="bg-danger-solid text-white hover:bg-danger-solid/90" onClick={() => pending && void deleteClip(pending)}>
              {t('delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </nav>
  )
}
