import { useEffect, useRef, useState } from 'react'
import { initController } from '@/app/controller'
import { useShortcuts } from '@/app/useShortcuts'
import { Desk } from '@/components/mx/Desk'
import { ExportDialog } from '@/components/mx/export/ExportDialog'
import { LibraryPane } from '@/components/mx/LibraryPane'
import { SettingsDialog } from '@/components/mx/settings/SettingsDialog'
import { Splitter } from '@/components/mx/Splitter'
import { Stage } from '@/components/mx/Stage'
import { Tape } from '@/components/mx/Tape'
import { TopBar } from '@/components/mx/TopBar'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { usePlayer } from '@/hooks/use-player'
import { useSplitter } from '@/hooks/use-splitter'
import { useT } from '@/i18n'
import { cn } from '@/lib/utils'
import { useUi } from '@/store/ui'

const LIB = { def: 264, min: 190, snap: 120 }
const DESK = { def: 292, min: 124 }

export default function App() {
  const t = useT()
  const work = useRef<HTMLDivElement>(null)
  const main = useRef<HTMLDivElement>(null)
  const libraryOpen = useUi((s) => s.libraryOpen)
  const setLibraryOpen = useUi((s) => s.setLibraryOpen)
  const fullscreen = useUi((s) => s.fullscreen)
  const playing = usePlayer((p) => p.playing, ['state'])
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
    max: () => Math.round((main.current?.clientHeight ?? 800) * 0.6),
    fromPointer: (e) => (main.current?.getBoundingClientRect().bottom ?? 0) - e.clientY - 3,
  })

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
        <div ref={work} className="flex min-h-0 flex-1">
          {libraryOpen && !fullscreen && (
            <>
              <div style={{ width: lib.size }} className="flex-none overflow-hidden"><LibraryPane /></div>
              <Splitter axis="x" split={lib} label={t('library')} />
            </>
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
      <ExportDialog />
      <SettingsDialog />
      <Toaster position="bottom-center" />
    </TooltipProvider>
  )
}
