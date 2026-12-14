import { useState } from 'react'
import { FileVideo, Folder, FolderOpen, Plus, Settings } from 'lucide-react'
import { addRoot, openFiles } from '@/app/controller'
import { useT } from '@/i18n'
import { useUi } from '@/store/ui'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { TabStrip } from './TabStrip'

function BarButton({ tip, on, onClick, children }: { tip: string; on?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={tip}
          aria-pressed={on}
          onClick={onClick}
          className={`mb-1 grid size-8 shrink-0 place-items-center rounded-md hover:bg-white/5 hover:text-foreground ${on ? 'text-foreground' : 'text-muted-foreground'}`}
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  )
}

/** The plus button: pick a file to play or a folder for the library. */
function AddMenu() {
  const t = useT()
  const [open, setOpen] = useState(false)
  const pick = (action: () => Promise<void>) => () => {
    setOpen(false)
    void action()
  }
  const item = 'flex h-9 w-full items-center gap-2.5 rounded-sm px-2.5 text-left text-sm hover:bg-white/10 focus-visible:bg-white/10 focus-visible:outline-none'
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={t('open')}
              className="mb-1 grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-white/5 hover:text-foreground"
            >
              <Plus className="size-5" />
            </button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>{t('open')}</TooltipContent>
      </Tooltip>
      <PopoverContent align="end" className="w-44 p-1">
        <button type="button" className={item} onClick={pick(openFiles)}>
          <FileVideo className="size-4" />
          {t('pickFile')}
        </button>
        <button type="button" className={item} onClick={pick(addRoot)}>
          <Folder className="size-4" />
          {t('pickFolder')}
        </button>
      </PopoverContent>
    </Popover>
  )
}

export function TopBar() {
  const t = useT()
  const setSettingsOpen = useUi((s) => s.setSettingsOpen)
  return (
    <header className="flex h-10 flex-none items-end gap-1 border-b border-black bg-well px-2.5">
      <BarButton tip={t('openFiles')} onClick={() => void openFiles()}>
        <FolderOpen className="size-5" />
      </BarButton>
      <TabStrip />
      <AddMenu />
      <BarButton tip={t('settings')} onClick={() => setSettingsOpen(true)}>
        <Settings className="size-5" />
      </BarButton>
    </header>
  )
}
