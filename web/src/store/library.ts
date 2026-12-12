import { filterClips, sortClips } from '@core/playlist.js'
import type { Clip } from '@/lib/types'
import { baseName } from './tabs'

export type SortKey = 'name' | 'chrono' | 'rating'

export interface LibraryView {
  sort: SortKey
  /** 1 ascending, -1 descending */
  dir: 1 | -1
  text: string
  minRating: number
}

export interface ClipGroup {
  /** folder name, or the root's own name for clips directly in a root */
  title: string
  clips: Clip[]
}

/** Clips as the library shows them: filtered, grouped by folder, folders and clips sorted. */
export function visibleGroups(clips: Clip[], view: LibraryView): ClipGroup[] {
  const filtered: Clip[] = filterClips(clips, { text: view.text, minRating: view.minRating })
  const groups = new Map<string, ClipGroup>()
  for (const c of filtered) {
    const key = `${c.root}|${c.folder}`
    if (!groups.has(key)) groups.set(key, { title: c.folder || baseName(c.root), clips: [] })
    groups.get(key)!.clips.push(c)
  }
  return [...groups.values()]
    .sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }))
    .map((g) => ({ ...g, clips: sortClips(g.clips, view.sort, view.dir) as Clip[] }))
}

/** The same clips flattened in display order: what previous/next and autoplay walk through. */
export const visibleList = (clips: Clip[], view: LibraryView): Clip[] => visibleGroups(clips, view).flatMap((g) => g.clips)
