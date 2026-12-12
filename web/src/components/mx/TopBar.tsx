import { Folder, FolderOpen, Plus, Settings } from 'lucide-react'
import { newEmptyTab, toggleLibrary } from '@/app/controller'
import { useT } from '@/i18n'
import { useUi } from '@/store/ui'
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

export function TopBar() {
  const t = useT()
  const open = useUi((s) => s.libraryOpen)
  const setSettingsOpen = useUi((s) => s.setSettingsOpen)
  return (
    <header className="flex h-10 flex-none items-end gap-1 border-b border-black bg-well px-2.5">
      <BarButton tip={t('library')} on={open} onClick={toggleLibrary}>
        {open ? <FolderOpen className="size-5" /> : <Folder className="size-5" />}
      </BarButton>
      <TabStrip />
      <BarButton tip={t('newTab')} onClick={newEmptyTab}>
        <Plus className="size-5" />
      </BarButton>
      <BarButton tip={t('settings')} onClick={() => setSettingsOpen(true)}>
        <Settings className="size-5" />
      </BarButton>
    </header>
  )
}
