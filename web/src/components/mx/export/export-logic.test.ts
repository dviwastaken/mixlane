import { buildRequest, checkForm, defaultOutputPath, fmtPos, initialForm, mixSummary, readTime, settingsFrom, summarize, twoPassAllowed, type ExportForm } from './export-logic'
import type { ExportSettings } from '@/lib/types'

const settings: ExportSettings = { mode: 'size', targetMB: 25, encoder: 'libx264', audioKbps: 128, twoPass: false, loudnorm: false, dropMuted: true, copyToClipboard: false }
const form = (over: Partial<ExportForm> = {}): ExportForm => ({
  clipboardOnly: false, path: 'C:\\out\\a_MIXED.mp4', start: '', end: '', mode: 'size', sizeMB: '25', encoder: 'libx264', audioKbps: '128',
  twoPass: false, loudnorm: false, dropMuted: true, alsoClipboard: false, ...over,
})

describe('paths and positions', () => {
  it('the default output sits next to the source, keeping its separator', () => {
    expect(defaultOutputPath('C:\\Clips\\Apex\\run 1.mkv')).toBe('C:\\Clips\\Apex\\run 1_MIXED.mp4')
    expect(defaultOutputPath('/home/k/clips/run.mkv')).toBe('/home/k/clips/run_MIXED.mp4')
  })

  it('formats positions with at most a tenth of a second', () => {
    expect(fmtPos(75)).toBe('1:15')
    expect(fmtPos(75.4)).toBe('1:15.4')
    expect(fmtPos(3725)).toBe('1:02:05')
    expect(fmtPos(0)).toBe('0:00')
  })

  it('reads typed times: empty is unset, junk is rejected', () => {
    expect(readTime('')).toEqual({ ok: true, value: null })
    expect(readTime(' 1:15.5 ')).toEqual({ ok: true, value: 75.5 })
    expect(readTime('90')).toEqual({ ok: true, value: 90 })
    expect(readTime('1:75')).toEqual({ ok: false })
    expect(readTime('abc')).toEqual({ ok: false })
  })
})

describe('checkForm', () => {
  it('accepts a plain form', () => {
    expect(checkForm(form())).toEqual({ ok: true, start: null, end: null, sizeMB: 25 })
  })
  it('rejects unreadable times, then a start that is not before the end', () => {
    expect(checkForm(form({ start: 'x' }))).toEqual({ ok: false, error: 'err_time' })
    expect(checkForm(form({ end: '1:99' }))).toEqual({ ok: false, error: 'err_time' })
    expect(checkForm(form({ start: '0:10', end: '0:10' }))).toEqual({ ok: false, error: 'err_range' })
    expect(checkForm(form({ start: '0:20', end: '0:10' }))).toEqual({ ok: false, error: 'err_range' })
    expect(checkForm(form({ start: '0:01', end: '0:10' }))).toMatchObject({ ok: true, start: 1, end: 10 })
  })
  it('a size target must be a positive number, but only in size mode', () => {
    expect(checkForm(form({ sizeMB: '' }))).toEqual({ ok: false, error: 'err_sizeNumber' })
    expect(checkForm(form({ sizeMB: '-3' }))).toEqual({ ok: false, error: 'err_sizeNumber' })
    expect(checkForm(form({ sizeMB: '', mode: 'quality' }))).toMatchObject({ ok: true })
    expect(checkForm(form({ sizeMB: '', mode: 'copy' }))).toMatchObject({ ok: true })
  })
  it('a file output needs a path; the clipboard does not', () => {
    expect(checkForm(form({ path: '  ' }))).toEqual({ ok: false, error: 'err_pathMissing' })
    expect(checkForm(form({ path: '', clipboardOnly: true }))).toMatchObject({ ok: true })
  })
})

describe('settings and request', () => {
  it('two-pass only applies to size mode with x264', () => {
    expect(twoPassAllowed('size', 'libx264')).toBe(true)
    expect(twoPassAllowed('quality', 'libx264')).toBe(false)
    expect(twoPassAllowed('size', 'h264_nvenc')).toBe(false)
    expect(settingsFrom(form({ twoPass: true, encoder: 'h264_nvenc' }), settings).twoPass).toBe(false)
    expect(settingsFrom(form({ twoPass: true }), settings).twoPass).toBe(true)
  })
  it('keeps the previous target when the size field is not a number, and 128 kbps when audio is blank', () => {
    const s = settingsFrom(form({ sizeMB: 'x', audioKbps: '', mode: 'quality' }), { ...settings, targetMB: 40 })
    expect(s).toMatchObject({ targetMB: 40, audioKbps: 128, mode: 'quality' })
  })
  it('the request carries the heard mix, the cut and the output; clipboard-only sends no path', () => {
    const checked = checkForm(form({ start: '0:01', end: '0:04' })) as Extract<ReturnType<typeof checkForm>, { ok: true }>
    const req = buildRequest('C:/clips/a.mkv', form({ start: '0:01', end: '0:04' }), checked, [1, 0, 0.5], settings)
    expect(req).toMatchObject({ path: 'C:/clips/a.mkv', volumes: [1, 0, 0.5], start: 1, end: 4, outputPath: 'C:\\out\\a_MIXED.mp4', mode: 'size', targetMB: 25 })
    const clip = buildRequest('C:/clips/a.mkv', form({ clipboardOnly: true }), { ok: true, start: null, end: null, sizeMB: 25 }, [1], settings)
    expect(clip.outputPath).toBeNull()
  })
})

describe('initial form', () => {
  const base = { src: 'C:\\c\\a.mkv', exportPath: null, markIn: null, markOut: null, settings, encoders: ['libx264', 'h264_nvenc'] }
  it('starts from the remembered options and the timeline marks', () => {
    const f = initialForm({ ...base, markIn: 2, markOut: 7.5, settings: { ...settings, mode: 'quality', targetMB: 50, loudnorm: true } })
    expect(f).toMatchObject({ path: 'C:\\c\\a_MIXED.mp4', start: '0:02', end: '0:07.5', mode: 'quality', sizeMB: '50', loudnorm: true, clipboardOnly: false })
  })
  it('reuses the path typed earlier on this tab', () => {
    expect(initialForm({ ...base, exportPath: 'D:\\x.mp4' }).path).toBe('D:\\x.mp4')
  })
  it('falls back to x264 when the remembered encoder is not on this machine', () => {
    expect(initialForm({ ...base, settings: { ...settings, encoder: 'h264_amf' } }).encoder).toBe('libx264')
    expect(initialForm({ ...base, settings: { ...settings, encoder: 'h264_nvenc' } }).encoder).toBe('h264_nvenc')
  })
})

describe('result and mix summary', () => {
  it('reads sizes in MB with the target, and the notices', () => {
    expect(summarize({ output: 'o', bytes: 5.5 * 1048576, targetBytes: 25 * 1048576, clipboard: true, notice: { extChanged: '.mkv' } }))
      .toEqual({ mb: '5.5', targetMB: '25', copied: true, extChanged: '.mkv', clipboardFailed: false })
    expect(summarize({ output: 'o', bytes: 1048576, notice: { clipboardFailed: true } })).toMatchObject({ mb: '1.0', targetMB: null, copied: false, clipboardFailed: true })
  })
  it('lists each track with the percent it will be exported at', () => {
    const audio = [{ index: 0, codec: 'aac', channels: 2, lang: null, title: 'Game' }, { index: 1, codec: 'aac', channels: 2, lang: 'eng', title: null }]
    expect(mixSummary(audio, [1, 0], 'Track')).toEqual([{ index: 0, name: 'Game', percent: 100 }, { index: 1, name: 'ENG', percent: 0 }])
  })
})
