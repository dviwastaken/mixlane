import { MixPlayer } from './player.js';
import { get, post, api, mediaUrl, cacheUrl, watchJob } from './api.js';
import { t, setLang, applyI18n } from './i18n.js';
import { formatClock } from '/core/time.js';
import { sortClips, filterClips, nextAfterEnd, neighbour, cycleAutoplay } from '/core/playlist.js';
import { chordFromEvent, matchAction } from '/core/keybinds.js';
import { openExportDialog, openSettingsDialog } from './dialogs.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  for (const k of kids.flat()) if (k != null) n.append(k);
  return n;
};
const icon = (name) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.innerHTML = `<use href="#i-${name}"/>`;
  return s;
};

const S = {
  settings: null, ffmpeg: { available: true, encoders: ['libx264'] },
  clips: [], sort: 'name', dir: 1, text: '', minRating: 0,
  tabs: [], active: null, nextId: 1, remainingMode: true, mixerOpen: true, loadToken: 0, seeking: false,
};
const video = $('video');
const player = new MixPlayer(video);
window.mixlane = { S, player }; // handy for debugging in devtools

const activeTab = () => S.tabs.find((x) => x.id === S.active) ?? null;
const baseName = (p) => p.split(/[\\/]/).pop();

/* ---------- helpers ---------- */
let toastTimer;
function toast(msg, ms = 2600) {
  const n = $('toast');
  n.textContent = msg;
  n.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (n.hidden = true), ms);
}

async function saveSettings(patch) {
  S.settings = await api('PUT', '/api/settings', patch);
  return S.settings;
}

function setBusy(on, pct = 0) {
  $('busy').hidden = !on;
  $('busyPct').textContent = Math.round(pct * 100);
  $('busy').querySelector('.ring').style.setProperty('--p', pct * 100);
}

function showBanner(text, actionLabel, action) {
  const b = $('banner');
  b.replaceChildren(el('span', { textContent: text }));
  if (actionLabel) b.append(el('button', { textContent: actionLabel, onclick: action }));
  b.hidden = false;
}
const hideBanner = () => ($('banner').hidden = true);

/** Wheel over a range input changes it by `step` instead of scrolling. */
function wheelStep(input, getStep) {
  input.addEventListener('wheel', (e) => {
    if (!S.settings.wheelOnSliders) return;
    e.preventDefault();
    const dir = e.deltaY < 0 ? 1 : -1;
    input.value = String(Math.max(+input.min, Math.min(+input.max, +input.value + dir * getStep(input))));
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, { passive: false });
}

/* ---------- library ---------- */
function visibleGroups() {
  const filtered = filterClips(S.clips, { text: S.text, minRating: S.minRating });
  const groups = new Map();
  for (const c of filtered) {
    const key = `${c.root}|${c.folder}`;
    if (!groups.has(key)) groups.set(key, { title: c.folder || baseName(c.root), clips: [] });
    groups.get(key).clips.push(c);
  }
  return [...groups.values()]
    .sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }))
    .map((g) => ({ ...g, clips: sortClips(g.clips, S.sort, S.dir) }));
}
const visibleList = () => visibleGroups().flatMap((g) => g.clips);

function renderLibrary() {
  const roots = $('roots');
  roots.replaceChildren(
    ...S.settings.roots.map((r) =>
      el('span', { className: 'chip', title: r }, el('span', { textContent: baseName(r) || r }),
        el('button', { className: 'icon sm', title: t('removeFolder'), onclick: async () => {
          await post('/api/roots/remove', { path: r });
          await refreshLibrary();
        } }, icon('close')))),
    el('button', { className: 'chip', title: t('addFolder'), onclick: addRoot }, icon('plus')),
  );
  const cur = activeTab()?.path;
  const list = $('libList');
  list.replaceChildren();
  for (const g of visibleGroups()) {
    list.append(el('div', { className: 'folder', textContent: g.title }));
    for (const c of g.clips) {
      const row = el('div', { className: `clip${c.path === cur ? ' active' : ''}`, title: c.path },
        el('span', { className: 'nm', textContent: c.name }),
        el('span', { className: 'act' },
          el('button', { title: t('reveal'), onclick: (e) => { e.stopPropagation(); post('/api/reveal', { path: c.path }); } }, icon('reveal')),
          el('button', { title: t('delete'), onclick: (e) => { e.stopPropagation(); deleteClip(c); } }, icon('trash'))),
        el('span', { className: 'rt', textContent: c.rating ? String(c.rating) : '' }));
      row.addEventListener('click', (e) => openPath(c.path, { newTab: e.ctrlKey || e.metaKey }));
      row.addEventListener('auxclick', (e) => e.button === 1 && openPath(c.path, { newTab: true }));
      row.addEventListener('dblclick', () => openPath(c.path, { newTab: true }));
      list.append(row);
    }
  }
}

async function refreshLibrary() {
  const lib = await get('/api/library');
  S.clips = lib.clips;
  S.settings = { ...S.settings, roots: lib.roots };
  renderLibrary();
}

async function addRoot() {
  const { path } = await post('/api/dialog/folder');
  if (!path) return;
  await post('/api/roots/add', { path });
  S.settings = (await get('/api/state')).settings;
  await refreshLibrary();
}

async function deleteClip(c) {
  if (!confirm(`${t('confirmDelete')}\n${c.name}`)) return;
  await post('/api/delete', { path: c.path });
  S.tabs.filter((x) => x.path === c.path).forEach((x) => closeTab(x.id));
  await refreshLibrary();
}

/* ---------- tabs ---------- */
function newTab(path = null) {
  const tab = { id: S.nextId++, path, name: path ? baseName(path) : t('newTab'), media: null,
    volumes: [], muted: [], solo: [], position: 0, markIn: null, markOut: null, rating: 0, proxy: null };
  S.tabs.push(tab);
  return tab;
}

function saveTabState() {
  const tab = activeTab();
  if (!tab || !tab.media) return;
  tab.position = player.time;
  tab.volumes = [...player.vols];
  tab.muted = [...player.muted];
  tab.solo = [...player.solo];
}

async function activate(id) {
  if (id === S.active) return;
  saveTabState();
  S.active = id;
  const tab = activeTab();
  renderTabs();
  if (tab?.media) await loadTab(tab);
  else showEmptyState();
  renderAll();
}

function closeTab(id) {
  const i = S.tabs.findIndex((x) => x.id === id);
  if (i < 0) return;
  const wasActive = S.active === id;
  S.tabs.splice(i, 1);
  if (wasActive) {
    player.unload();
    S.active = null;
    const next = S.tabs[Math.min(i, S.tabs.length - 1)];
    if (next) activate(next.id);
    else renderAll();
  } else renderTabs();
}

function renderTabs() {
  const box = $('tabs');
  box.replaceChildren(...S.tabs.map((tab) => {
    const n = el('div', { className: `tab${tab.id === S.active ? ' active' : ''}`, title: tab.path ?? '', draggable: true },
      el('span', { textContent: tab.name }),
      el('button', { className: 'x', title: t('closeTab'), onclick: (e) => { e.stopPropagation(); closeTab(tab.id); } }, icon('close')));
    n.addEventListener('click', () => activate(tab.id));
    n.addEventListener('auxclick', (e) => e.button === 1 && closeTab(tab.id));
    n.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/x-mixlane-tab', String(tab.id)));
    n.addEventListener('dragover', (e) => { e.preventDefault(); n.classList.add('dragover'); });
    n.addEventListener('dragleave', () => n.classList.remove('dragover'));
    n.addEventListener('drop', (e) => {
      e.preventDefault();
      n.classList.remove('dragover');
      const from = Number(e.dataTransfer.getData('text/x-mixlane-tab'));
      if (!from || from === tab.id) return;
      const a = S.tabs.findIndex((x) => x.id === from);
      const [moved] = S.tabs.splice(a, 1);
      S.tabs.splice(S.tabs.findIndex((x) => x.id === tab.id), 0, moved);
      renderTabs();
    });
    return n;
  }));
}

/* ---------- opening and loading ---------- */
async function openPath(path, { newTab: inNew = false } = {}) {
  let tab = activeTab();
  if (inNew || !tab) {
    saveTabState();
    tab = newTab(path);
    S.active = tab.id;
  }
  try {
    const media = await post('/api/open', { path });
    tab.path = path;
    tab.name = baseName(path);
    tab.media = media;
    tab.volumes = []; tab.muted = []; tab.solo = []; tab.position = 0; tab.markIn = tab.markOut = null; tab.proxy = null;
    tab.rating = S.clips.find((c) => c.path === path)?.rating ?? 0;
    renderTabs();
    await loadTab(tab);
    get('/api/state').then((s) => { S.settings = s.settings; renderEmpty(); });
  } catch (e) {
    toast(t(`err_${e.code}`) !== `err_${e.code}` ? t(`err_${e.code}`) : t('err_generic'));
    if (!tab.media) closeTab(tab.id);
  }
  renderAll();
}

let currentWatch = null;
async function loadTab(tab, { forceTracks = false } = {}) {
  const token = ++S.loadToken;
  hideBanner();
  const media = tab.media;
  let trackUrls = null;
  try {
    if (media.audio.length > 0 && (forceTracks || media.audio.length > 1)) {
      if (!S.ffmpeg.available) throw Object.assign(new Error('ffmpeg-missing'), { code: 'ffmpeg-missing' });
      setBusy(true, 0);
      const { jobId } = await post('/api/tracks', { path: tab.path });
      currentWatch = watchJob(jobId, (j) => token === S.loadToken && setBusy(true, j.progress));
      const job = await currentWatch.promise;
      currentWatch = null;
      if (job.status === 'cancelled') { setBusy(false); if (token === S.loadToken) { tab.media = null; tab.path = null; renderAll(); showEmptyState(); } return; }
      if (job.status !== 'done') throw Object.assign(new Error(job.error?.message), { code: job.error?.code, detail: job.error?.detail });
      trackUrls = job.result.tracks.map((x) => cacheUrl(job.result.key, x.file));
    }
    if (token !== S.loadToken) return;
    const videoUrl = tab.proxy ? cacheUrl(tab.proxy.key, tab.proxy.file) : media.video ? mediaUrl(tab.path) : null;
    await player.load({ media, videoUrl, trackUrls, volumes: tab.volumes, muted: tab.muted, solo: tab.solo });
    if (token !== S.loadToken) return;
    player.setRate(player.rate);
    if (tab.position > 0) player.seek(tab.position);
  } catch (e) {
    toast(t(`err_${e.code}`) !== `err_${e.code}` ? t(`err_${e.code}`) : t('err_generic'));
  } finally {
    if (token === S.loadToken) setBusy(false);
  }
  renderAll();
}

async function buildProxy() {
  const tab = activeTab();
  if (!tab) return;
  hideBanner();
  setBusy(true, 0);
  const { jobId } = await post('/api/proxy', { path: tab.path });
  currentWatch = watchJob(jobId, (j) => setBusy(true, j.progress));
  const job = await currentWatch.promise;
  currentWatch = null;
  setBusy(false);
  if (job.status !== 'done') return toast(t('err_ffmpeg-failed'));
  tab.proxy = job.result;
  tab.position = player.time;
  await loadTab(tab, { forceTracks: true });
}

player.addEventListener('videoerror', () => {
  const tab = activeTab();
  if (!tab?.media?.video || tab.proxy) return;
  showBanner(t('codecBanner'), t('proxyBtn'), buildProxy);
});
player.addEventListener('trackerror', () => toast(t('err_generic')));
player.addEventListener('ended', () => {
  const tab = activeTab();
  const next = tab && nextAfterEnd(visibleList(), tab.path, S.settings.autoplay);
  if (next) openPath(next.path).then(() => player.play());
});

$('busyCancel').onclick = () => currentWatch?.cancel();

/* ---------- empty state ---------- */
function showEmptyState() {
  player.unload();
  renderEmpty();
}
function renderEmpty() {
  const tab = activeTab();
  const has = !!tab?.media;
  $('empty').hidden = has;
  $('transport').hidden = !has;
  if (!has) {
    $('mixer').hidden = true;
    $('recent').replaceChildren(...S.settings.recent.slice(0, 8).map((p) =>
      el('button', { className: 'chip', title: p, onclick: () => openPath(p) }, el('span', { textContent: baseName(p) }))));
  }
}

async function openFiles() {
  const { files } = await post('/api/dialog/files');
  files.forEach((f, i) => openPath(f, { newTab: i > 0 || !!activeTab()?.media }));
}

/* ---------- mixer ---------- */
function trackName(tab, i) {
  const a = tab.media.audio[i];
  return a.title || a.lang?.toUpperCase() || `${t('track')} ${i + 1}`;
}

function renderMixer() {
  const tab = activeTab();
  const box = $('mixer');
  if (!tab?.media || !tab.media.audio.length || !S.mixerOpen) { box.hidden = true; return; }
  box.hidden = false;
  box.replaceChildren(...tab.media.audio.map((_, i) => {
    const out = el('span', { className: 'val', textContent: `${Math.round(player.vols[i] * 100)}` });
    const fader = el('input', { type: 'range', min: 0, max: 200, step: 1, value: Math.round((player.vols[i] ?? 1) * 100), title: trackName(tab, i) });
    const meter = el('div', { className: 'meter' }, el('i'));
    const m = el('button', { textContent: 'M', title: t('mute'), className: player.muted[i] ? 'on' : '' });
    const s = el('button', { textContent: 'S', title: t('solo'), className: player.solo[i] ? 'on' : '' });
    m.dataset.k = 'm'; s.dataset.k = 's';
    const strip = el('div', { className: 'strip' },
      el('div', { className: 'name', textContent: trackName(tab, i), title: trackName(tab, i) }),
      el('div', { className: 'fader' }, fader, meter), out, el('div', { className: 'ms' }, m, s));
    const refresh = () => strip.classList.toggle('off', player.effectiveVolumes()[i] === 0);
    fader.addEventListener('input', () => { player.setVolume(i, fader.value / 100); out.textContent = fader.value; refresh(); });
    fader.addEventListener('dblclick', () => { fader.value = 100; fader.dispatchEvent(new Event('input')); });
    wheelStep(fader, () => S.settings.steps.volume);
    m.onclick = () => { player.setMuted(i, !player.muted[i]); box.querySelectorAll('.strip').forEach((x, k) => x.classList.toggle('off', player.effectiveVolumes()[k] === 0)); m.classList.toggle('on', player.muted[i]); };
    s.onclick = () => { player.setSolo(i, !player.solo[i]); s.classList.toggle('on', player.solo[i]); box.querySelectorAll('.strip').forEach((x, k) => x.classList.toggle('off', player.effectiveVolumes()[k] === 0)); };
    strip.dataset.i = String(i);
    refresh();
    return strip;
  }));
}

let meterRaf = 0;
function meterLoop() {
  const strips = $('mixer').querySelectorAll('.strip');
  strips.forEach((st, i) => { st.querySelector('.meter i').style.height = `${Math.round(player.level(i) * 100)}%`; });
  meterRaf = player.playing && !$('mixer').hidden ? requestAnimationFrame(meterLoop) : 0;
}

/* ---------- transport ---------- */
function updateTime() {
  const dur = player.duration;
  const cur = player.time;
  $('tCur').textContent = formatClock(cur);
  $('tRem').textContent = S.remainingMode ? `-${formatClock(Math.max(0, dur - cur))}` : formatClock(dur);
  if (!S.seeking && dur) $('seek').value = String(Math.round((cur / dur) * 10000));
  const tab = activeTab();
  for (const [id, v] of [['markIn', tab?.markIn], ['markOut', tab?.markOut]]) {
    const m = $(id);
    m.style.display = v != null && dur ? 'block' : 'none';
    if (v != null && dur) m.style.left = `${(v / dur) * 100}%`;
  }
}

function updatePlayIcon() {
  $('bPlay').querySelector('use').setAttribute('href', player.playing ? '#i-pause' : '#i-play');
  if (player.playing && !meterRaf) meterRaf = requestAnimationFrame(meterLoop);
}

function updateAutoIcon() {
  const mode = S.settings.autoplay;
  $('bAuto').querySelector('use').setAttribute('href', `#i-${mode === 'forward' ? 'fwd' : mode === 'backward' ? 'bwd' : 'off'}`);
  $('bAuto').classList.toggle('on', mode !== 'off');
  $('bAuto').title = t(`auto_${mode}`);
}

function updateTransport() {
  const tab = activeTab();
  updateTime();
  updatePlayIcon();
  updateAutoIcon();
  $('rating').value = String(tab?.rating ?? 0);
  $('ratingOut').textContent = String(tab?.rating ?? 0);
  $('speed').value = String(Math.round(player.rate * 100));
  $('speedLbl').textContent = `${+player.rate.toFixed(2)}×`;
  $('bMixer').classList.toggle('on', S.mixerOpen);
}

player.addEventListener('time', updateTime);
player.addEventListener('state', updatePlayIcon);
player.addEventListener('rate', updateTransport);

$('bPlay').onclick = () => player.toggle();
video.addEventListener('click', () => player.toggle());
video.addEventListener('dblclick', toggleFullscreen);
$('seek').addEventListener('input', () => { S.seeking = true; player.seek((+$('seek').value / 10000) * player.duration); });
$('seek').addEventListener('change', () => { S.seeking = false; $('seek').blur(); });
wheelStep($('seek'), () => (S.settings.steps.progress / Math.max(1, player.duration)) * 10000);
$('tRem').onclick = () => { S.remainingMode = !S.remainingMode; updateTime(); };
$('bNext').onclick = () => step('forward');
$('bPrev').onclick = () => step('backward');
$('bMixer').onclick = () => { S.mixerOpen = !S.mixerOpen; renderMixer(); updateTransport(); };
$('bAuto').onclick = async () => { await saveSettings({ autoplay: cycleAutoplay(S.settings.autoplay) }); updateAutoIcon(); };
$('bFull').onclick = toggleFullscreen;
$('bExport').onclick = () => doExport();
$('bSpeed').onclick = () => ($('speedPop').hidden = !$('speedPop').hidden);
$('speed').addEventListener('input', () => player.setRate($('speed').value / 100));
wheelStep($('speed'), () => 5);
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.pop-host')) $('speedPop').hidden = true; });
$('rating').addEventListener('input', () => ($('ratingOut').textContent = $('rating').value));
$('rating').addEventListener('change', async () => {
  const tab = activeTab();
  if (!tab) return;
  const { rating } = await post('/api/rating', { path: tab.path, rating: +$('rating').value });
  tab.rating = rating;
  const c = S.clips.find((x) => x.path === tab.path);
  if (c) c.rating = rating;
  renderLibrary();
  $('rating').blur();
});
wheelStep($('rating'), () => S.settings.steps.rating);

function step(direction) {
  const tab = activeTab();
  const n = tab && neighbour(visibleList(), tab.path, direction);
  if (n) openPath(n.path).then(() => player.play());
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else $('stage').requestFullscreen?.();
}

function doExport() {
  const tab = activeTab();
  if (!tab?.media) return;
  openExportDialog({
    tab, player, S, t,
    refreshFfmpeg: async () => { S.ffmpeg = (await get('/api/state')).ffmpeg; },
    onMarks: updateTime,
    onExported: () => refreshLibrary().catch(() => {}),
    saveSettings,
  });
}

/* ---------- idle hide + dragging ---------- */
let idleTimer;
function wake() {
  $('stage').classList.remove('idle');
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => player.playing && document.fullscreenElement && $('stage').classList.add('idle'), 2500);
}
$('stage').addEventListener('mousemove', wake);
document.addEventListener('fullscreenchange', wake);

const stage = $('stage');
stage.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); stage.classList.add('dragging'); } });
stage.addEventListener('dragleave', () => stage.classList.remove('dragging'));
stage.addEventListener('drop', async (e) => {
  stage.classList.remove('dragging');
  if (!e.dataTransfer.files.length) return;
  e.preventDefault();
  for (const f of e.dataTransfer.files) {
    // Browsers hide real paths; the desktop shell can resolve them, otherwise match the library by name+size.
    const real = window.mixlaneNative?.pathForFile?.(f);
    const hit = real ? { path: real } : S.clips.find((c) => c.name === f.name && c.size === f.size);
    if (hit) await openPath(hit.path, { newTab: true });
    else toast(t('dropMiss'));
  }
});
$('tabs').addEventListener('dblclick', (e) => { if (e.target === $('tabs')) openFiles(); });

/* ---------- keyboard ---------- */
const ACTIONS = {
  playPause: () => player.toggle(),
  seekBack: () => player.seek(player.time - S.settings.steps.progress),
  seekForward: () => player.seek(player.time + S.settings.steps.progress),
  seekBackLarge: () => player.seek(player.time - S.settings.steps.progress * 6),
  seekForwardLarge: () => player.seek(player.time + S.settings.steps.progress * 6),
  prevClip: () => step('backward'),
  nextClip: () => step('forward'),
  speedDown: () => player.setRate(player.rate - 0.25),
  speedUp: () => player.setRate(player.rate + 0.25),
  fullscreen: toggleFullscreen,
  openExport: doExport,
  toggleLibrary: () => toggleLibrary(),
};
window.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || document.querySelector('dialog[open]')) return;
  const tag = e.target.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'INPUT' && e.target.type !== 'range')) return;
  const action = matchAction(chordFromEvent(e), S.settings.bindings);
  if (!action) return;
  if (action !== 'toggleLibrary' && action !== 'fullscreen' && !activeTab()?.media) return;
  e.preventDefault();
  ACTIONS[action]();
});

function toggleLibrary() {
  $('library').classList.toggle('closed');
}

/* ---------- wiring ---------- */
$('btnLib').onclick = toggleLibrary;
$('btnNew').onclick = () => { saveTabState(); const tab = newTab(); S.active = tab.id; player.unload(); showEmptyState(); renderAll(); };
$('btnOpen').onclick = openFiles;
$('btnSettings').onclick = () => openSettingsDialog({ S, t, saveSettings, onChange: () => { setLang(S.settings.language); renderAll(); } });
$('libSearch').addEventListener('input', () => { S.text = $('libSearch').value; renderLibrary(); });
$('libSort').addEventListener('change', () => { S.sort = $('libSort').value; renderLibrary(); });
$('libDir').onclick = () => { S.dir *= -1; $('libDir').textContent = S.dir === 1 ? '↑' : '↓'; renderLibrary(); };
$('libMinRating').addEventListener('input', () => { S.minRating = +$('libMinRating').value; $('libMinOut').textContent = S.minRating; renderLibrary(); });

function renderAll() {
  applyI18n();
  renderTabs();
  renderLibrary();
  renderEmpty();
  renderMixer();
  updateTransport();
  if (!S.ffmpeg.available && $('banner').hidden) {
    showBanner(t('noFfmpeg'), t('install'), installFfmpeg);
  }
}

async function installFfmpeg() {
  showBanner(t('installing'));
  const { jobId } = await post('/api/ffmpeg/install');
  const job = await watchJob(jobId).promise;
  S.ffmpeg = (await get('/api/state')).ffmpeg;
  hideBanner();
  if (!S.ffmpeg.available) showBanner(t('noFfmpeg'), t('retry'), installFfmpeg);
  else toast(t('done'));
}

window.addEventListener('focus', () => S.settings && refreshLibrary().catch(() => {}));

async function init() {
  const state = await get('/api/state');
  S.settings = state.settings;
  S.ffmpeg = state.ffmpeg;
  setLang(S.settings.language);
  newTab();
  S.active = S.tabs[0].id;
  renderAll();
  await refreshLibrary();
}
init();
