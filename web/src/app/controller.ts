/**
 * What the app does when the user acts: open a clip, build its audio tracks, switch tabs, step through
 * the library. Components call these; they read and write the stores and drive the one player.
 */
import { toast } from 'sonner'
import { ApiError, cacheUrl, get, mediaUrl, post, watchJob, type JobWatch } from '@/lib/api'
import type { Clip, Media, ProxyResult, TracksResult } from '@/lib/types'
import { errorText, setLang, t } from '@/i18n'
import { native } from '@/lib/native'
import { player } from '@/player/instance'
import { snapshotMix } from '@/player/snapshot'
import { selectActiveTab, useStore } from '@/store'
import { visibleList } from '@/store/library'
import { useUi } from '@/store/ui'
import { isNarrow } from '@/hooks/use-media'
import { nextAfterEnd, neighbour } from '@core/playlist.js'

const store = () => useStore.getState()
const ui = () => useUi.getState()
const activeTab = () => selectActiveTab(store())
const tabById = (id: number) => store().tabs.find((t) => t.id === id)
const fail = (e: unknown) => toast(errorText(e instanceof ApiError ? e.code : undefined))

/** Bumped whenever a load is superseded, so a slow load never overwrites a newer one. */
let loadToken = 0
/** The tab whose clip is currently loaded in the player; its mix is the one worth saving. */
let loadedTabId: number | null = null
let current: JobWatch<never> | null = null

/** Remember position and mix of the loaded clip in its tab (before switching away). */
export function saveTabState() {
  const tab = activeTab()
  if (!tab?.media || tab.id !== loadedTabId) return
  store().patchTab(tab.id, snapshotMix(player))
}

function unloadPlayer() {
  loadToken++
  current?.cancel()
  current = null
  player.unload()
  loadedTabId = null
  ui().setBusy(null)
}

export function syncFfmpegBanner() {
  const { ffmpeg } = store()
  const banner = ui().banner
  if (!ffmpeg.available) ui().setBanner({ kind: 'ffmpeg' })
  else if (banner?.kind === 'ffmpeg') ui().setBanner(null)
}

async function loadTab(tabId: number, { forceTracks = false } = {}) {
  const first = tabById(tabId)
  if (!first?.media || !first.path) return
  const token = ++loadToken
  ui().setBanner(null)
  const { media, path } = first
  let trackUrls: string[] | null = null
  try {
    if (media.audio.length > 0 && (forceTracks || media.audio.length > 1)) {
      if (!store().ffmpeg.available) throw new ApiError('ffmpeg-missing')
      ui().setBusy(0)
      const { jobId } = await post<{ jobId: string }>('/api/tracks', { path })
      const watch = watchJob<TracksResult>(jobId, (j) => {
        if (token === loadToken) ui().setBusy(j.progress)
      })
      current = watch as unknown as JobWatch<never>
      const job = await watch.promise
      current = null
      if (job.status === 'cancelled') {
        if (token === loadToken) {
          store().patchTab(tabId, { media: null, path: null, name: '' })
          player.unload()
          loadedTabId = null
        }
        return
      }
      if (job.status !== 'done' || !job.result) throw new ApiError(job.error?.code ?? 'error', job.error?.message, job.error?.detail)
      const { key, tracks } = job.result
      trackUrls = tracks.map((x) => cacheUrl(key, x.file))
    }
    if (token !== loadToken) return
    const tab = tabById(tabId) ?? first // the proxy may have been attached while tracks were built
    const videoUrl = tab.proxy ? cacheUrl(tab.proxy.key, tab.proxy.file) : media.video ? mediaUrl(path) : null
    await player.load({ media, videoUrl, trackUrls, volumes: tab.volumes, muted: tab.muted, solo: tab.solo })
    if (token !== loadToken) return
    loadedTabId = tabId
    player.setRate(player.rate)
    if (tab.position > 0) player.seek(tab.position)
  } catch (e) {
    fail(e)
  } finally {
    if (token === loadToken) ui().setBusy(null)
  }
}

export async function openPath(path: string, { newTab = false } = {}) {
  if (isNarrow()) useUi.setState({ libraryOpen: false }) // the floating library gets out of the way (not remembered)
  const active = activeTab()
  let id: number
  if (newTab || !active) {
    saveTabState()
    id = store().addTab(path)
  } else id = active.id
  try {
    const media = await post<Media>('/api/open', { path })
    store().openInTab(id, path, media)
    await loadTab(id)
    void store().loadState().then(syncFfmpegBanner, () => {})
  } catch (e) {
    fail(e)
    if (!tabById(id)?.media) closeTab(id)
  }
}

export async function activate(id: number) {
  if (id === store().activeId) return
  saveTabState()
  store().activate(id)
  const tab = activeTab()
  if (tab?.media) await loadTab(tab.id)
  else unloadPlayer()
}

export function closeTab(id: number) {
  const wasActive = store().activeId === id
  const next = store().closeTab(id)
  if (!wasActive) return
  unloadPlayer()
  if (next != null && activeTab()?.media) void loadTab(next)
}

export function newEmptyTab() {
  saveTabState()
  store().addTab()
  unloadPlayer()
}

/** The codec banner's action: build an H.264 preview, then reload with it. */
export async function buildProxy() {
  const tab = activeTab()
  if (!tab?.path) return
  ui().setBanner(null)
  ui().setBusy(0)
  try {
    const { jobId } = await post<{ jobId: string }>('/api/proxy', { path: tab.path })
    const watch = watchJob<ProxyResult>(jobId, (j) => ui().setBusy(j.progress))
    current = watch as unknown as JobWatch<never>
    const job = await watch.promise
    current = null
    ui().setBusy(null)
    if (job.status !== 'done' || !job.result) {
      if (job.status !== 'cancelled') toast(errorText('ffmpeg-failed'))
      return
    }
    store().patchTab(tab.id, { proxy: job.result, position: player.time })
    await loadTab(tab.id, { forceTracks: true })
  } catch (e) {
    ui().setBusy(null)
    fail(e)
  }
}

/** Library folders: pick one with the native dialog, or drop one from the list. */
export async function addRoot() {
  try {
    const { path } = await post<{ path: string | null }>('/api/dialog/folder')
    if (!path) return
    await post('/api/roots/add', { path })
    await store().loadState()
    await store().refreshLibrary()
    ui().setLibraryOpen(true) // show what the folder added
  } catch (e) {
    fail(e)
  }
}

export async function removeRoot(path: string) {
  try {
    await post('/api/roots/remove', { path })
    await store().refreshLibrary()
  } catch (e) {
    fail(e)
  }
}

export async function revealClip(path: string) {
  try {
    await post('/api/reveal', { path })
  } catch (e) {
    fail(e)
  }
}

/** Move a clip to the Recycle Bin (the caller has already asked), close its tabs and refresh the list. */
export async function deleteClip(clip: Clip) {
  try {
    await post('/api/delete', { path: clip.path })
    store().tabs.filter((t) => t.path === clip.path).forEach((t) => closeTab(t.id))
    await store().refreshLibrary()
  } catch (e) {
    fail(e)
  }
}

/** Open the export dialog; it needs the list of encoders, which is normally there by now. */
export async function openExport() {
  if (!store().ffmpeg.version) await store().loadEncoders().catch(() => {})
  ui().setExportOpen(true)
}

export const cancelBusy = () => current?.cancel()

export function step(direction: 'forward' | 'backward') {
  const tab = activeTab()
  const next = tab?.path ? neighbour(visibleList(store().clips, store().view), tab.path, direction) : null
  if (next) void openPath(next.path).then(() => player.play())
}

export async function setRating(rating: number) {
  const tab = activeTab()
  if (!tab?.path) return
  try {
    const r = await post<{ rating: number }>('/api/rating', { path: tab.path, rating })
    store().setClipRating(tab.path, r.rating)
  } catch (e) {
    fail(e)
  }
}

export async function openFiles() {
  try {
    const { files } = await post<{ files: string[] }>('/api/dialog/files')
    files.forEach((f, i) => void openPath(f, { newTab: i > 0 || !!activeTab()?.media }))
  } catch (e) {
    fail(e)
  }
}

/** Dropped files: the desktop shell resolves real paths, a browser can only match library clips by name and size. */
export async function dropFiles(files: File[]) {
  for (const f of files) {
    const real = native()?.pathForFile?.(f)
    const hit = real ? { path: real } : store().clips.find((c) => c.name === f.name && c.size === f.size)
    if (hit) await openPath(hit.path, { newTab: true })
    else toast(t('dropMiss'))
  }
}

/**
 * Files the desktop app is asked to open (double click, "Open with Mixlane", a second launch). They open one after
 * another: the first fills an empty tab, the rest get their own, however fast they arrive. The last one starts playing,
 * as a double click does in any player.
 */
export function bindNativeFiles() {
  const n = native()
  if (!n?.onOpenFile) return
  let chain: Promise<void> = Promise.resolve()
  let pending = 0
  n.onOpenFile((path) => {
    pending++
    chain = chain.then(async () => {
      await openPath(path, { newTab: !!activeTab()?.media })
      pending--
      const tab = activeTab()
      // not when more files follow, it failed to open, or the user has moved to another tab meanwhile
      if (pending === 0 && tab?.path === path && tab.id === loadedTabId) await player.play()
    })
  })
}

export async function installFfmpeg() {
  ui().setBanner({ kind: 'installing' })
  try {
    const { jobId } = await post<{ jobId: string }>('/api/ffmpeg/install')
    await watchJob(jobId).promise
    await store().loadState()
  } catch (e) {
    fail(e)
  }
  if (store().ffmpeg.available) {
    ui().setBanner(null)
    toast(t('done'))
  } else ui().setBanner({ kind: 'install-failed' })
}

export function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen()
  else void document.documentElement.requestFullscreen?.() // the whole page, so tooltips and popovers stay visible
}

export function toggleLibrary() {
  ui().setLibraryOpen(!ui().libraryOpen)
}

let languageBound = false

/** Follow the language setting: whenever it changes (settings dialog) the interface switches at once. */
export function bindLanguage() {
  if (languageBound) return
  languageBound = true
  useStore.subscribe((s, prev) => {
    if (s.settings && s.settings.language !== prev.settings?.language) setLang(s.settings.language)
  })
}

let started = false

/** Ask the desktop shell whether a newer release has been downloaded; it checks GitHub on its own schedule. */
export async function pollUpdate() {
  try {
    const s = await get<{ status: string; version?: string }>('/api/update')
    if (s.status === 'off') return // a browser tab or a dev run: nothing to update
    if (s.status === 'ready' && s.version) return ui().setUpdate(s.version)
  } catch {
    /* offline: try again */
  }
  setTimeout(() => void pollUpdate(), 60_000)
}

/** Close the app, install the downloaded update and start the new version. */
export async function installUpdate() {
  try {
    await post('/api/update/install')
  } catch (e) {
    fail(e)
  }
}

/** Load settings and the library. Fails visibly: a banner offers a retry instead of an empty window. */
export async function loadInitial() {
  try {
    const state = await store().loadState()
    setLang(state.settings.language)
    if (ui().banner?.kind === 'offline') ui().setBanner(null)
    syncFfmpegBanner()
    if (store().tabs.length === 0) store().addTab()
    bindNativeFiles() // before the library: a clip the app was started with must not wait for the folders to be scanned
    await store().refreshLibrary()
  } catch {
    ui().setBanner({ kind: 'offline' })
  }
}

/** Wire the player and the window to the stores and load the first state. Safe to call twice. */
export async function initController() {
  if (started) return
  started = true
  bindLanguage()
  player.on('videoerror', () => {
    const tab = activeTab()
    if (tab?.media?.video && !tab.proxy) ui().setBanner({ kind: 'codec' })
  })
  player.on('trackerror', () => toast(t('err_generic')))
  player.on('ended', () => {
    const tab = activeTab()
    const next = tab?.path ? nextAfterEnd(visibleList(store().clips, store().view), tab.path, store().settings?.autoplay ?? 'off') : null
    if (next) void openPath(next.path).then(() => player.play())
  })
  document.addEventListener('fullscreenchange', () => ui().setFullscreen(!!document.fullscreenElement))
  window.addEventListener('focus', () => {
    if (store().settings) store().refreshLibrary().catch(() => {})
  })
  await loadInitial()
  setTimeout(() => void store().loadEncoders().then(syncFfmpegBanner, () => {}), 4000) // not while the first clip starts
  void pollUpdate()
}

// Handy in devtools and for end-to-end checks.
;(window as unknown as { mixlane: unknown }).mixlane = { player, store: useStore, ui: useUi, get }
