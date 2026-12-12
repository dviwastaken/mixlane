import { useEffect, useState } from 'react'
import { RotateCcw, Settings } from 'lucide-react'
import { ACTIONS, DEFAULT_BINDINGS, prettyChord } from '@core/keybinds.js'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import { useT } from '@/i18n'
import type { Language, Settings as SettingsData } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useStore } from '@/store'
import { useUi } from '@/store/ui'
import { focusDialog } from '../focus-dialog'
import { Key } from '../Key'
import { captureKey } from './capture'

const LANGUAGES: { value: Language; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'en', label: 'English' },
  { value: 'tr', label: 'Türkçe' },
]

const STEPS = [
  { key: 'volume', label: 'stepVolume', min: 1, max: 25 },
  { key: 'rating', label: 'stepRating', min: 1, max: 5 },
  { key: 'progress', label: 'stepProgress', min: 1, max: 60 },
] as const

const field = 'well h-8 w-16 rounded-md px-2 text-center tabular-nums text-foreground outline-none focus-visible:outline-2 focus-visible:outline-cap'

function StepInput({ id, label, min, max, value, onCommit }: { id: string; label: string; min: number; max: number; value: number; onCommit: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    const v = Number(draft)
    setDraft(null)
    if (draft !== null && draft.trim() !== '' && Number.isFinite(v) && v !== value) onCommit(v)
  }
  return (
    <div className="flex flex-col items-center gap-1">
      <input
        id={id}
        type="number"
        min={min}
        max={max}
        className={field}
        value={draft ?? String(value)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
      <label htmlFor={id} className="text-[13px] text-muted-foreground">{label}</label>
    </div>
  )
}

function Body() {
  const t = useT()
  const settings = useStore((s) => s.settings as SettingsData)
  const save = useStore((s) => s.saveSettings)
  const setOpen = useUi((s) => s.setSettingsOpen)
  const [capturing, setCapturing] = useState<string | null>(null)
  const [message, setMessage] = useState('')

  // While a shortcut is recorded, the next key is ours: it must not reach the app's own shortcuts or close the dialog.
  useEffect(() => {
    if (!capturing) return
    const on = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()
      const r = captureKey(e, capturing, useStore.getState().settings!.bindings)
      if (r.kind === 'wait') return
      if (r.kind === 'error') setMessage(r.reason === 'conflict' ? `${t('usedBy')} ${t(`act_${r.with}`)}` : t('badKey'))
      if (r.kind === 'set') void save({ bindings: { ...useStore.getState().settings!.bindings, [capturing]: r.chord } })
      setCapturing(null)
    }
    window.addEventListener('keydown', on, true)
    return () => window.removeEventListener('keydown', on, true)
  }, [capturing, save, t])

  return (
    <Dialog open onOpenChange={(o) => !o && setOpen(false)}>
      <DialogContent className="max-h-[90vh] max-w-xl gap-4 overflow-y-auto" aria-describedby={undefined} onOpenAutoFocus={focusDialog}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Settings className="size-5" />{t('setTitle')}</DialogTitle>
        </DialogHeader>

        <div className="flex items-center justify-between gap-3">
          <span className="text-muted-foreground">{t('language')}</span>
          <div className="flex gap-1.5" role="group" aria-label={t('language')}>
            {LANGUAGES.map((l) => (
              <Key key={l.value} size="sm" tip={l.label} on={settings.language === l.value} onClick={() => void save({ language: l.value })}>
                {l.label}
              </Key>
            ))}
          </div>
        </div>

        <label className="flex items-center justify-between gap-3">
          <span>{t('wheel')}</span>
          <Switch checked={settings.wheelOnSliders} onCheckedChange={(v) => void save({ wheelOnSliders: v })} aria-label={t('wheel')} />
        </label>

        <div className="flex items-start justify-between gap-3">
          <span className="pt-1.5 text-muted-foreground">{t('steps')}</span>
          <div className="flex gap-3">
            {STEPS.map((s) => (
              <StepInput key={s.key} id={`step-${s.key}`} label={t(s.label)} min={s.min} max={s.max} value={settings.steps[s.key]}
                onCommit={(v) => void save({ steps: { ...settings.steps, [s.key]: v } })} />
            ))}
          </div>
        </div>

        <h3 className="border-t border-border pt-3 font-medium">{t('keys')}</h3>
        <div className="grid grid-cols-[1fr_auto_1fr_auto] items-center gap-x-3 gap-y-1.5">
          {ACTIONS.map((a) => (
            <div key={a} className="contents">
              <span>{t(`act_${a}`)}</span>
              <button
                type="button"
                title={t('clickChange')}
                aria-label={`${t(`act_${a}`)}: ${capturing === a ? t('pressKeys') : prettyChord(settings.bindings[a])}`}
                onClick={() => { setMessage(''); setCapturing(a) }}
                className={cn('well h-7 min-w-24 rounded-md px-2.5 text-center tabular-nums outline-none focus-visible:outline-2 focus-visible:outline-cap', capturing === a && 'text-led-amber outline-1 outline-led-amber')}
              >
                {capturing === a ? t('pressKeys') : prettyChord(settings.bindings[a])}
              </button>
            </div>
          ))}
        </div>
        <div role="alert" className="min-h-5 text-destructive">{message}</div>

        <DialogFooter>
          <Button variant="secondary" onClick={() => { setMessage(''); setCapturing(null); void save({ bindings: { ...DEFAULT_BINDINGS } }) }}>
            <RotateCcw />{t('reset')}
          </Button>
          <Button onClick={() => setOpen(false)}>{t('close')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Mounted only while open and once the settings have loaded. */
export function SettingsDialog() {
  const open = useUi((s) => s.settingsOpen)
  const ready = useStore((s) => !!s.settings)
  return open && ready ? <Body /> : null
}
