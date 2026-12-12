import { create } from 'zustand'

export type Banner = { kind: 'offline' } | { kind: 'codec' } | { kind: 'ffmpeg' } | { kind: 'installing' } | { kind: 'install-failed' }

const read = <T,>(key: string, d: T): T => {
  try {
    const v = localStorage.getItem(`mx.${key}`)
    return v === null ? d : (JSON.parse(v) as T)
  } catch {
    return d
  }
}
export const persist = (key: string, v: unknown) => {
  try {
    localStorage.setItem(`mx.${key}`, JSON.stringify(v))
  } catch {
    /* private mode: sizes just do not stick */
  }
}

/** View state that is not part of the data: what is open, what is busy. */
export interface Ui {
  /** 0..1 while a job runs (tracks, proxy); null when idle */
  busy: number | null
  banner: Banner | null
  libraryOpen: boolean
  /** show the remaining time instead of the total */
  remainingMode: boolean
  fullscreen: boolean
  /** the export dialog is open */
  exportOpen: boolean
  /** the settings dialog is open */
  settingsOpen: boolean
  setBusy: (v: number | null) => void
  setBanner: (b: Banner | null) => void
  setLibraryOpen: (on: boolean) => void
  toggleRemaining: () => void
  setFullscreen: (on: boolean) => void
  setExportOpen: (on: boolean) => void
  setSettingsOpen: (on: boolean) => void
}

export const useUi = create<Ui>()((set) => ({
  busy: null,
  banner: null,
  libraryOpen: read('libraryOpen', !window.matchMedia?.('(max-width: 899px)').matches),
  remainingMode: true,
  fullscreen: false,
  exportOpen: false,
  settingsOpen: false,
  setBusy: (busy) => set({ busy }),
  setBanner: (banner) => set({ banner }),
  setLibraryOpen: (libraryOpen) => {
    persist('libraryOpen', libraryOpen)
    set({ libraryOpen })
  },
  toggleRemaining: () => set((s) => ({ remainingMode: !s.remainingMode })),
  setFullscreen: (fullscreen) => set({ fullscreen }),
  setExportOpen: (exportOpen) => set({ exportOpen }),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
}))
