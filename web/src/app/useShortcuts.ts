import { useEffect } from 'react'
import { step, toggleFullscreen, toggleLibrary } from '@/app/controller'
import { player } from '@/player/instance'
import { useUi } from '@/store/ui'
import { selectActiveTab, useStore } from '@/store'
import { chordFromEvent, matchAction } from '@core/keybinds.js'

/** Actions the keyboard can trigger. */
const ACTIONS: Record<string, (stepS: number) => void> = {
  playPause: () => void player.toggle(),
  seekBack: (s) => player.seek(player.time - s),
  seekForward: (s) => player.seek(player.time + s),
  seekBackLarge: (s) => player.seek(player.time - s * 6),
  seekForwardLarge: (s) => player.seek(player.time + s * 6),
  prevClip: () => step('backward'),
  nextClip: () => step('forward'),
  speedDown: () => player.setRate(player.rate - 0.25),
  speedUp: () => player.setRate(player.rate + 0.25),
  fullscreen: toggleFullscreen,
  toggleLibrary,
  openExport: () => useUi.getState().setExportOpen(true),
}
const WITHOUT_CLIP = new Set(['toggleLibrary', 'fullscreen'])

export function useShortcuts() {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector('dialog[open], [role="dialog"]')) return
      const el = e.target as HTMLElement
      const tag = el.tagName
      if (tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'INPUT' && (el as HTMLInputElement).type !== 'range') || el.isContentEditable) return
      const s = useStore.getState()
      const action = matchAction(chordFromEvent(e), s.settings?.bindings ?? {})
      const run = action && ACTIONS[action]
      if (!run) return
      if (!WITHOUT_CLIP.has(action) && !selectActiveTab(s)?.media) return
      e.preventDefault()
      run(s.settings?.steps.progress ?? 5)
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])
}
