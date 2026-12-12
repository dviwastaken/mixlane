import { useEffect, useState } from 'react'
import { Folder, Play } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { getState } from '@/lib/api'
import { parseTimeInput } from '@core/time.js'

type State = Awaited<ReturnType<typeof getState>>

export default function App() {
  const [state, setState] = useState<State | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    getState().then(setState, () => setFailed(true))
  }, [])

  return (
    <TooltipProvider>
      <main className="grid h-full place-items-center">
        <div className="flex items-center gap-4">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button size="icon" aria-label="Play"><Play /></Button>
            </TooltipTrigger>
            <TooltipContent>Play</TooltipContent>
          </Tooltip>
          <span className="text-2xl font-medium">Mixlane</span>
          <span data-testid="state" className="flex items-center gap-2 text-muted-foreground">
            <Folder className="size-4" />
            {failed ? '–' : state ? `${state.version} · ${parseTimeInput('1:05')}s` : '…'}
            <i className={`size-2 rounded-full ${state?.ffmpeg.available ? 'bg-led-green' : failed || state ? 'bg-led-red' : 'bg-muted'}`} />
          </span>
        </div>
      </main>
    </TooltipProvider>
  )
}
