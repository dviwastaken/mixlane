import type { Media, ProxyResult } from '@/lib/types'

/** One open clip. The player holds the live mix; a tab keeps what must survive switching tabs. */
export interface Tab {
  id: number
  path: string | null
  /** file name, empty for an untitled tab (the UI shows its own label) */
  name: string
  media: Media | null
  /** linear gain per audio track, 1 = 100 % */
  volumes: number[]
  muted: boolean[]
  solo: boolean[]
  position: number
  markIn: number | null
  markOut: number | null
  rating: number
  /** H.264 preview built for a codec the browser cannot decode */
  proxy: ProxyResult | null
  /** last output path typed in the export dialog, kept while the tab lives */
  exportPath: string | null
}

export const baseName = (p: string) => p.split(/[\\/]/).pop() ?? p

export const emptyTab = (id: number, path: string | null = null): Tab => ({
  id,
  path,
  name: path ? baseName(path) : '',
  media: null,
  volumes: [],
  muted: [],
  solo: [],
  position: 0,
  markIn: null,
  markOut: null,
  rating: 0,
  proxy: null,
  exportPath: null,
})

/** Reset a tab for a freshly opened clip (keeps the id and the slot in the strip). */
export const openedTab = (tab: Tab, path: string, media: Media, rating: number): Tab => ({
  ...emptyTab(tab.id, path),
  media,
  rating,
})

/**
 * Remove a tab. If it was the active one, the tab that slides into its place becomes active
 * (the previous one when it was last), or none when the strip is empty.
 */
export function removeTab(tabs: Tab[], activeId: number | null, id: number): { tabs: Tab[]; activeId: number | null } {
  const i = tabs.findIndex((t) => t.id === id)
  if (i < 0) return { tabs, activeId }
  const rest = tabs.filter((t) => t.id !== id)
  if (activeId !== id) return { tabs: rest, activeId }
  return { tabs: rest, activeId: rest[Math.min(i, rest.length - 1)]?.id ?? null }
}

/** Drag-sort: put `fromId` where `toId` is. */
export function reorderTab(tabs: Tab[], fromId: number, toId: number): Tab[] {
  if (fromId === toId) return tabs
  const from = tabs.find((t) => t.id === fromId)
  if (!from || !tabs.some((t) => t.id === toId)) return tabs
  const rest = tabs.filter((t) => t.id !== fromId)
  rest.splice(rest.findIndex((t) => t.id === toId), 0, from)
  return rest
}
