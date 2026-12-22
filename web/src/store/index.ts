import { useMemo } from 'react'
import { create } from 'zustand'
import { get, put } from '@/lib/api'
import type { AppState, Clip, Ffmpeg, Library, Media, Settings } from '@/lib/types'
import { visibleGroups, visibleList, type LibraryView } from './library'
import { emptyTab, openedTab, removeTab, reorderTab, type Tab } from './tabs'

export interface Store {
  /** app */
  ready: boolean
  version: string
  platform: string
  settings: Settings | null
  ffmpeg: Ffmpeg
  /** library */
  clips: Clip[]
  view: LibraryView
  /** tabs */
  tabs: Tab[]
  activeId: number | null
  nextId: number

  loadState: () => Promise<AppState>
  /** version and usable encoders: slow to find out, so only the export needs to wait for it */
  loadEncoders: () => Promise<void>
  saveSettings: (patch: Partial<Settings> | Record<string, unknown>) => Promise<Settings>
  refreshLibrary: () => Promise<void>
  setView: (patch: Partial<LibraryView>) => void
  setClipRating: (path: string, rating: number) => void

  addTab: (path?: string | null) => number
  closeTab: (id: number) => number | null
  activate: (id: number) => void
  moveTab: (fromId: number, toId: number) => void
  patchTab: (id: number, patch: Partial<Tab>) => void
  /** a clip finished opening in this tab: reset the tab around it */
  openInTab: (id: number, path: string, media: Media) => void
}

export const initialView: LibraryView = { sort: 'name', dir: 1, text: '', minRating: 0 }

export const useStore = create<Store>()((set, getState) => ({
  ready: false,
  version: '',
  platform: '',
  settings: null,
  ffmpeg: { available: true, version: null, encoders: ['libx264'] },
  clips: [],
  view: initialView,
  tabs: [],
  activeId: null,
  nextId: 1,

  loadState: async () => {
    const s = await get<AppState>('/api/state')
    set((old) => ({
      ready: true, version: s.version, platform: s.platform, settings: s.settings,
      // an answer that left before the encoders were known must not undo them
      ffmpeg: s.ffmpeg.available && !s.ffmpeg.version && old.ffmpeg.version ? old.ffmpeg : s.ffmpeg,
    }))
    return s
  },

  loadEncoders: async () => set({ ffmpeg: await get<Ffmpeg>('/api/ffmpeg') }),

  saveSettings: async (patch) => {
    const settings = await put<Settings>('/api/settings', patch)
    set({ settings })
    return settings
  },

  refreshLibrary: async () => {
    const lib = await get<Library>('/api/library')
    // read again on every window focus and usually the same: keep the old list then, so nothing is drawn again
    if (JSON.stringify(lib.clips) === JSON.stringify(getState().clips)) lib.clips = getState().clips
    const ratings = new Map(lib.clips.map((c) => [c.path, c.rating]))
    set((s) => ({
      clips: lib.clips,
      settings: s.settings && { ...s.settings, roots: lib.roots },
      // a clip opened before the library was read has no rating yet
      tabs: s.tabs.map((t) => {
        const rating = t.path ? ratings.get(t.path) : undefined
        return rating === undefined || rating === t.rating ? t : { ...t, rating }
      }),
    }))
  },

  setView: (patch) => set((s) => ({ view: { ...s.view, ...patch } })),

  setClipRating: (path, rating) =>
    set((s) => ({
      clips: s.clips.map((c) => (c.path === path ? { ...c, rating } : c)),
      tabs: s.tabs.map((t) => (t.path === path ? { ...t, rating } : t)),
    })),

  addTab: (path = null) => {
    const id = getState().nextId
    set((s) => ({ tabs: [...s.tabs, emptyTab(id, path)], nextId: id + 1, activeId: id }))
    return id
  },

  closeTab: (id) => {
    const { tabs, activeId } = removeTab(getState().tabs, getState().activeId, id)
    set({ tabs, activeId })
    return activeId
  },

  activate: (id) => set((s) => (s.tabs.some((t) => t.id === id) ? { activeId: id } : s)),

  moveTab: (fromId, toId) => set((s) => ({ tabs: reorderTab(s.tabs, fromId, toId) })),

  patchTab: (id, patch) => set((s) => ({ tabs: s.tabs.map((t) => (t.id === id ? { ...t, ...patch } : t)) })),

  openInTab: (id, path, media) =>
    set((s) => ({
      tabs: s.tabs.map((t) => (t.id === id ? openedTab(t, path, media, s.clips.find((c) => c.path === path)?.rating ?? 0) : t)),
    })),
}))

export const selectActiveTab = (s: Store): Tab | null => s.tabs.find((t) => t.id === s.activeId) ?? null

/** Derived lists are memoised on their inputs: a selector that returned a fresh array every call would re-render forever. */
export function useVisibleGroups() {
  const clips = useStore((s) => s.clips)
  const view = useStore((s) => s.view)
  return useMemo(() => visibleGroups(clips, view), [clips, view])
}

export function useVisibleList() {
  const clips = useStore((s) => s.clips)
  const view = useStore((s) => s.view)
  return useMemo(() => visibleList(clips, view), [clips, view])
}
