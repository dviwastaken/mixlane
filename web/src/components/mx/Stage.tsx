import { useEffect, useRef, useState } from 'react'
import { FileVideo, Folder, X } from 'lucide-react'
import { addRoot, buildProxy, cancelBusy, dropFiles, installFfmpeg, installUpdate, loadInitial, openFiles, openPath, toggleFullscreen } from '@/app/controller'
import { useT } from '@/i18n'
import { baseName } from '@/store/tabs'
import { player, videoElement } from '@/player/instance'
import { cn } from '@/lib/utils'
import { selectActiveTab, useStore } from '@/store'
import { useUi } from '@/store/ui'
import { Key } from './Key'

function Banner() {
  const t = useT()
  const banner = useUi((s) => s.banner)
  const update = useUi((s) => s.update)
  if (!banner && !update) return null
  const [text, action, run] =
    !banner ? [`${t('updateReady')} ${update}`, t('updateNow'), installUpdate]
    : banner.kind === 'offline' ? [t('offline'), t('retry'), loadInitial]
    : banner.kind === 'codec' ? [t('codecBanner'), t('proxyBtn'), buildProxy]
    : banner.kind === 'ffmpeg' ? [t('noFfmpeg'), t('install'), installFfmpeg]
    : banner.kind === 'install-failed' ? [t('noFfmpeg'), t('retry'), installFfmpeg]
    : [t('installing'), null, null]
  return (
    <div role="status" className="absolute top-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-[#6b5316] bg-[#2a2112] px-3 py-2 text-led-amber">
      <span>{text}</span>
      {action && run && (
        <button type="button" onClick={() => void run()} className="h-7 rounded-md bg-led-amber px-3 text-[#231a05]">
          {action}
        </button>
      )}
    </div>
  )
}

function Busy() {
  const t = useT()
  const busy = useUi((s) => s.busy)
  if (busy === null) return null
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3.5 bg-black/65" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(busy * 100)}>
      <div className="ring grid size-[84px] place-items-center rounded-full" style={{ '--p': busy * 100 } as React.CSSProperties}>
        <b className="grid size-[68px] place-items-center rounded-full bg-background text-lg font-semibold">{Math.round(busy * 100)}</b>
      </div>
      <Key size="sm" tip={t('cancel')} onClick={cancelBusy}>
        <X />
      </Key>
    </div>
  )
}

const NO_RECENT: string[] = [] // a fresh [] per call would make the selector unstable

function EmptyState() {
  const t = useT()
  const recent = useStore((s) => s.settings?.recent ?? NO_RECENT)
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-6">
      <div className="flex gap-5">
        <Key tip={t('pickFile')} onClick={() => void openFiles()} className="!size-24 !rounded-3xl">
          <FileVideo className="!size-11" />
        </Key>
        <Key tip={t('pickFolder')} onClick={() => void addRoot()} className="!size-24 !rounded-3xl">
          <Folder className="!size-11" />
        </Key>
      </div>
      <div className="flex max-w-[80%] flex-wrap justify-center gap-2">
        {recent.slice(0, 8).map((p) => (
          <button key={p} type="button" title={p} onClick={() => void openPath(p)} className="h-7 max-w-64 truncate rounded-full bg-key px-3 text-[13px] text-muted-foreground hover:text-foreground">
            {baseName(p)}
          </button>
        ))}
      </div>
    </div>
  )
}

/** The picture: the player's <video>, the empty state, progress and warnings. Also a drop target for files. */
export function Stage() {
  const host = useRef<HTMLDivElement>(null)
  const hasClip = useStore((s) => !!selectActiveTab(s)?.media)
  const busy = useUi((s) => s.busy !== null)
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    const h = host.current!
    h.prepend(videoElement)
    return () => videoElement.remove()
  }, [])

  return (
    <div
      ref={host}
      className={cn('relative size-full bg-black', dragging && 'after:pointer-events-none after:absolute after:inset-2 after:z-30 after:rounded-2xl after:border-2 after:border-dashed after:border-cap')}
      onClick={(e) => e.target === videoElement && void player.toggle()}
      onDoubleClick={(e) => e.target === videoElement && toggleFullscreen()}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          setDragging(true)
        }
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        setDragging(false)
        if (!e.dataTransfer.files.length) return
        e.preventDefault()
        void dropFiles([...e.dataTransfer.files])
      }}
    >
      {!hasClip && !busy && <EmptyState />}
      <Banner />
      <Busy />
    </div>
  )
}
