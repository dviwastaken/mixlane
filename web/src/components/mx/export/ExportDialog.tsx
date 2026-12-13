import { useState } from 'react'
import { ChevronDown, ChevronRight, Clipboard, Crosshair, Download, FolderOpen, SlidersHorizontal } from 'lucide-react'
import { revealClip, syncFfmpegBanner } from '@/app/controller'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { NativeSelect } from '@/components/ui/native-select'
import { Progress } from '@/components/ui/progress'
import { Switch } from '@/components/ui/switch'
import { useJob } from '@/hooks/use-job'
import { errorText, useT } from '@/i18n'
import { ApiError, post } from '@/lib/api'
import type { ExportMode } from '@/lib/types'
import { cn } from '@/lib/utils'
import { player } from '@/player/instance'
import { selectActiveTab, useStore } from '@/store'
import { useUi } from '@/store/ui'
import { focusDialog } from '../focus-dialog'
import { Key } from '../Key'
import { channelColor } from '../mixer/fader-math'
import {
  buildRequest, checkForm, defaultOutputName, dirOf, fmtPos, initialForm, mixSummary, readTime, SIZE_PRESETS, settingsFrom, summarize, twoPassAllowed,
  type ExportForm, type ExportResult,
} from './export-logic'

const MODES: { value: ExportMode; label: 'modeSize' | 'modeQuality' | 'modeCopy' }[] = [
  { value: 'size', label: 'modeSize' },
  { value: 'quality', label: 'modeQuality' },
  { value: 'copy', label: 'modeCopy' },
]

const X264_ONLY = ['libx264'] // a constant: a fresh array per call would make the selector unstable

const field = 'well h-8 w-full min-w-0 rounded-md px-2.5 text-foreground outline-none focus-visible:outline-2 focus-visible:outline-cap disabled:opacity-50'

function Row({ label, htmlFor, children }: { label: string; htmlFor?: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[5.5rem_1fr] items-center gap-2">
      <label htmlFor={htmlFor} className="text-muted-foreground">{label}</label>
      <div className="flex min-w-0 items-center gap-2">{children}</div>
    </div>
  )
}

function Check({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={cn('flex items-center justify-between gap-3', disabled && 'opacity-50')}>
      <span>{label}</span>
      <Switch checked={checked} onCheckedChange={onChange} disabled={disabled} aria-label={label} />
    </label>
  )
}

/** The form, progress and result of one export. Mounted only while the dialog is open, so it always starts fresh. */
function ExportBody() {
  const t = useT()
  const tab = useStore(selectActiveTab)!
  const settings = useStore((s) => s.settings!)
  const encoders = useStore((s) => (s.ffmpeg.encoders?.length ? s.ffmpeg.encoders : X264_ONLY))
  const setOpen = useUi((s) => s.setExportOpen)
  const { job, progress, busy, run, cancel, reset } = useJob<ExportResult>()
  const [form, setForm] = useState<ExportForm>(() =>
    initialForm({ src: tab.path!, exportPath: tab.exportPath, markIn: tab.markIn, markOut: tab.markOut, settings: settings.export, encoders }),
  )
  const [error, setError] = useState<{ text: string; detail?: string } | null>(null)
  const [starting, setStarting] = useState(false)
  const [result, setResult] = useState<ExportResult | null>(null)
  const set = <K extends keyof ExportForm>(k: K, v: ExportForm[K]) => setForm((f) => ({ ...f, [k]: v }))

  const volumes = player.effectiveVolumes()
  const mix = mixSummary(tab.media!.audio, volumes, t('track'), { system: t('systemSound'), mic: t('microphone') })
  const working = starting || busy
  const twoPassOk = twoPassAllowed(form.mode, form.encoder)

  const close = async () => {
    if (busy) await cancel()
    reset()
    const s = readTime(form.start), e = readTime(form.end)
    if (s.ok && e.ok) useStore.getState().patchTab(tab.id, { markIn: s.value, markOut: e.value }) // the timeline keeps showing the cut
    setOpen(false)
  }

  const browse = async () => {
    try {
      const { path } = await post<{ path: string | null }>('/api/dialog/save', { dir: dirOf(form.path || tab.path!), name: defaultOutputName(tab.path!) })
      if (path) set('path', path)
    } catch (e) {
      setError({ text: errorText(e instanceof ApiError ? e.code : undefined) })
    }
  }

  const go = async () => {
    setError(null)
    setResult(null)
    const checked = checkForm(form)
    if (!checked.ok) return setError({ text: t(checked.error) })
    const req = buildRequest(tab.path!, form, checked, player.effectiveVolumes(), settings.export)
    useStore.getState().patchTab(tab.id, { markIn: checked.start, markOut: checked.end, exportPath: form.path.trim() })
    setStarting(true)
    try {
      await useStore.getState().saveSettings({ export: settingsFrom(form, settings.export) })
      const { jobId } = await post<{ jobId: string }>('/api/export', req)
      const done = await run(jobId)
      if (done.status === 'done' && done.result) {
        setResult(done.result)
        void useStore.getState().refreshLibrary().catch(() => {})
      } else if (done.status === 'error') {
        setError({ text: errorText(done.error?.code), detail: typeof done.error?.detail === 'string' ? done.error.detail : undefined })
        if (done.error?.code === 'ffmpeg-missing') void useStore.getState().loadState().then(syncFfmpegBanner, () => {})
      } else reset()
    } catch (e) {
      const err = e instanceof ApiError ? e : null
      setError({ text: errorText(err?.code), detail: typeof err?.detail === 'string' ? err.detail : undefined })
    } finally {
      setStarting(false)
    }
  }

  const summary = result ? summarize(result) : null
  const phase = job?.message || 'encode'

  return (
    <Dialog open onOpenChange={(o) => !o && void close()}>
      <DialogContent className="max-h-[90vh] max-w-md gap-4 overflow-y-auto" aria-describedby={undefined} onOpenAutoFocus={focusDialog}>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2"><Download className="size-5" />{t('expTitle')}</DialogTitle>
      </DialogHeader>

      <div className="flex flex-wrap gap-1.5" aria-label={t('tracksUsed')}>
        {mix.map((m) => (
          <span key={m.index} className={cn('flex h-6 items-center gap-1.5 rounded-full bg-key px-2.5 text-[13px]', m.percent === 0 && 'opacity-50')}>
            <i className="size-2 rounded-full" style={{ background: channelColor(m.index) }} />
            {m.name}
            <span className="text-muted-foreground tabular-nums">{m.percent}%</span>
          </span>
        ))}
      </div>

      <div className="flex flex-col gap-3">
        <Check label={t('clipboardOnly')} checked={form.clipboardOnly} onChange={(v) => set('clipboardOnly', v)} />

        {!form.clipboardOnly && (
          <Row label={t('path')} htmlFor="x-path">
            <input id="x-path" className={field} spellCheck={false} value={form.path} onChange={(e) => set('path', e.target.value)} />
            <Key size="sm" tip={t('browse')} onClick={() => void browse()}><FolderOpen /></Key>
          </Row>
        )}

        {(['start', 'end'] as const).map((k) => (
          <Row key={k} label={t(k)} htmlFor={`x-${k}`}>
            <input id={`x-${k}`} className={cn(field, 'tabular-nums')} spellCheck={false} placeholder={k === 'start' ? '0:00' : fmtPos(tab.media!.duration)} value={form[k]} onChange={(e) => set(k, e.target.value)} />
            <Key size="sm" tip={t('fromPlayhead')} onClick={() => set(k, fmtPos(player.time))}><Crosshair /></Key>
          </Row>
        ))}

        <div className="flex gap-1.5" role="group">
          {MODES.map((m) => (
            <Key key={m.value} size="sm" wide on={form.mode === m.value} tip={t(m.label)} onClick={() => set('mode', m.value)}>
              {t(m.label)}
            </Key>
          ))}
        </div>

        {form.mode === 'size' && (
          <Row label={t('targetSize')} htmlFor="x-size">
            <input id="x-size" type="number" min={1} step={1} className={cn(field, 'w-24 flex-none tabular-nums')} value={form.sizeMB} onChange={(e) => set('sizeMB', e.target.value)} />
            {SIZE_PRESETS.map((n) => (
              <Key key={n} size="sm" tip={`${n} MB`} on={Number(form.sizeMB) === n} onClick={() => set('sizeMB', String(n))}>
                <span className="tabular-nums">{n}</span>
              </Key>
            ))}
          </Row>
        )}

        <Collapsible>
          <CollapsibleTrigger className="group flex items-center gap-2 text-muted-foreground hover:text-foreground">
            <ChevronRight className="size-4 group-data-[state=open]:hidden" />
            <ChevronDown className="hidden size-4 group-data-[state=open]:block" />
            <SlidersHorizontal className="size-4" />
            {t('encoder')}
          </CollapsibleTrigger>
          <CollapsibleContent className="flex flex-col gap-3 pt-3">
            <Row label={t('encoder')} htmlFor="x-enc">
              <NativeSelect id="x-enc" className="well h-8 border-0 bg-transparent" disabled={form.mode === 'copy'} value={form.encoder} onChange={(e) => set('encoder', e.target.value as ExportForm['encoder'])}>
                {encoders.map((e) => <option key={e} value={e}>{e}</option>)}
              </NativeSelect>
            </Row>
            <Row label={t('audioKbps')} htmlFor="x-ak">
              <input id="x-ak" type="number" min={32} max={512} step={32} className={cn(field, 'w-24 flex-none tabular-nums')} value={form.audioKbps} onChange={(e) => set('audioKbps', e.target.value)} />
            </Row>
            <Check label={t('twoPass')} checked={form.twoPass && twoPassOk} disabled={!twoPassOk} onChange={(v) => set('twoPass', v)} />
            <Check label={t('loudnorm')} checked={form.loudnorm} onChange={(v) => set('loudnorm', v)} />
            <Check label={t('dropMuted')} checked={form.dropMuted} onChange={(v) => set('dropMuted', v)} />
            <Check label={t('alsoClipboard')} checked={form.alsoClipboard && !form.clipboardOnly} disabled={form.clipboardOnly} onChange={(v) => set('alsoClipboard', v)} />
          </CollapsibleContent>
        </Collapsible>
      </div>

      {error && (
        <div role="alert" className="flex flex-col gap-2 text-danger">
          <span>{error.text}</span>
          {error.detail && (
            <Collapsible>
              <CollapsibleTrigger className="text-muted-foreground hover:text-foreground">{t('details')}</CollapsibleTrigger>
              <CollapsibleContent>
                <pre className="well mt-1 max-h-40 overflow-auto rounded-md p-2 text-[12px] whitespace-pre-wrap text-muted-foreground">{error.detail}</pre>
              </CollapsibleContent>
            </Collapsible>
          )}
        </div>
      )}

      {(working || summary) && (
        <div className="flex flex-col gap-1.5">
          <Progress value={summary ? 100 : Math.round(progress * 100)} aria-label={t('expTitle')} />
          <div className="text-muted-foreground tabular-nums" aria-live="polite">
            {summary ? (
              <>
                {t('done')}: {summary.mb} MB{summary.targetMB && ` / ${summary.targetMB}`}
                {summary.copied && <span className="ml-2 inline-flex items-center gap-1"><Clipboard className="size-3.5" />{t('copied')}</span>}
                {summary.extChanged && <span className="ml-2">{t('extChanged')} {summary.extChanged}</span>}
                {summary.clipboardFailed && <span className="ml-2 text-led-amber">{t('clipFailed')}</span>}
              </>
            ) : (
              `${t(`phase_${phase}`)} ${Math.round(progress * 100)}%`
            )}
          </div>
        </div>
      )}

      <DialogFooter>
        <Button variant="secondary" onClick={() => void close()}>{t('close')}</Button>
        {result?.kept ? (
          <Button onClick={() => void revealClip(result.output)}>{t('reveal2')}</Button>
        ) : (
          <Button disabled={working} onClick={() => void go()}>{t('go')}</Button>
        )}
      </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Mounted only while the export dialog is open and a clip is loaded, so the form always starts fresh. */
export function ExportDialog() {
  const open = useUi((s) => s.exportOpen)
  const ready = useStore((s) => !!selectActiveTab(s)?.media && !!s.settings)
  return open && ready ? <ExportBody /> : null
}
