import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { initController } from '@/app/controller'
import { useShortcuts } from '@/app/useShortcuts'
import { Desk } from '@/components/mx/Desk'
import { LibraryPane } from '@/components/mx/LibraryPane'
import { Splitter } from '@/components/mx/Splitter'
import { Stage } from '@/components/mx/Stage'
import { Tape } from '@/components/mx/Tape'
import { TopBar } from '@/components/mx/TopBar'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { usePlayer } from '@/hooks/use-player'
import { useMedia, NARROW_QUERY } from '@/hooks/use-media'
import { useSplitter } from '@/hooks/use-splitter'
import { useT } from '@/i18n'
import { cn } from '@/lib/utils'
import { useUi } from '@/store/ui'

// not needed for the first picture: fetched right after it
const ExportDialog = lazy(() => import('@/components/mx/export/ExportDialog').then((m) => ({ default: m.ExportDialog })))
const SettingsDialog = lazy(() => import('@/components/mx/settings/SettingsDialog').then((m) => ({ default: m.SettingsDialog })))

const LIB = { def: 264, min: 190, snap: 120 }
// the desk starts at its smallest height until the user drags it (then the chosen height is remembered)
const DESK = { def: 124, min: 124 }

export default function App() {
  const t = useT()
  const work = useRef<HTMLDivElement>(null)
  const main = useRef<HTMLDivElement>(null)
  const libraryOpen = useUi((s) => s.libraryOpen)
  const setLibraryOpen = useUi((s) => s.setLibraryOpen)
  const fullscreen = useUi((s) => s.fullscreen)
  const playing = usePlayer((p) => p.playing, ['state'])
  const narrow = useMedia(NARROW_QUERY)
  const [idle, setIdle] = useState(false)

  useShortcuts()
  useEffect(() => void initController(), [])

  const lib = useSplitter({
    id: 'libw', def: LIB.def, min: LIB.min, axis: 'x', snap: LIB.snap,
    max: () => Math.round((work.current?.clientWidth ?? 1280) * 0.45),
    fromPointer: (e) => e.clientX - (work.current?.getBoundingClientRect().left ?? 0),
    onCollapse: (collapsed) => setLibraryOpen(!collapsed),
  })
  const desk = useSplitter({
    id: 'deskh', def: DESK.def, min: DESK.min, axis: 'y',
    // a short window keeps more of the picture: 40 % instead of 60 %
    max: () => { const h = main.current?.clientHeight ?? 800; return Math.round(h * (h < 600 ? 0.4 : 0.6)) },
    fromPointer: (e) => (main.current?.getBoundingClientRect().bottom ?? 0) - e.clientY - 3,
  })

  useEffect(() => {
    if (!narrow || !libraryOpen) return
    const on = (e: KeyboardEvent) => e.key === 'Escape' && !document.querySelector('[role="dialog"]') && useUi.setState({ libraryOpen: false })
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [narrow, libraryOpen])

  // fullscreen: the dock hides after 2.5 s without the pointer moving while playing
  useEffect(() => {
    if (!fullscreen) return void setIdle(false)
    let timer: ReturnType<typeof setTimeout>
    const wake = () => {
      setIdle(false)
      clearTimeout(timer)
      if (playing) timer = setTimeout(() => setIdle(true), 2500)
    }
    wake()
    window.addEventListener('pointermove', wake)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointermove', wake)
    }
  }, [fullscreen, playing])

  return (
    <TooltipProvider delayDuration={500}>
      <div className="flex h-full flex-col">
        <div className={cn(fullscreen && 'hidden')}><TopBar /></div>
        <div ref={work} className="relative flex min-h-0 flex-1">
          {libraryOpen && !fullscreen && !narrow && (
            <>
              <div style={{ width: lib.size }} className="flex-none overflow-hidden"><LibraryPane /></div>
              <Splitter axis="x" split={lib} label={t('library')} />
            </>
          )}
          {libraryOpen && !fullscreen && narrow && (
            <div style={{ width: Math.min(lib.size, 320) }} className="absolute inset-y-0 left-0 z-30 max-w-[85%] overflow-hidden border-r border-black shadow-[8px_0_24px_#000a]"><LibraryPane /></div>
          )}
          <div ref={main} className={cn('mx-main relative flex min-w-0 flex-1 flex-col', fullscreen && 'fs', idle && 'idle')}>
            <div className="mx-stage relative min-h-0 flex-1"><Stage /></div>
            <div className="mx-dock flex-none">
              <Tape />
              <Splitter axis="y" split={desk} label={t('mixer')} />
              <div style={{ height: desk.size }}><Desk /></div>
            </div>
          </div>
        </div>
      </div>
      <Suspense><ExportDialog /></Suspense>
      <Suspense><SettingsDialog /></Suspense>
      <Toaster position="bottom-center" />
    </TooltipProvider>
  )
}
