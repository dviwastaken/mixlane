import { api, post, watchJob } from './api.js';
import { applyI18n, t } from './i18n.js';
import { parseTimeInput, formatClock } from '/core/time.js';
import { outputExtension } from '/core/media.js';
import { chordFromEvent, validateChord, prettyChord, DEFAULT_BINDINGS, ACTIONS } from '/core/keybinds.js';

const q = (root, sel) => root.querySelector(sel);
const dirOf = (p) => p.slice(0, Math.max(p.lastIndexOf('\\'), p.lastIndexOf('/')));
const stem = (p) => p.split(/[\\/]/).pop().replace(/\.[^.]*$/, '');
const fmtPos = (s) => {
  const whole = Math.floor(s);
  const ms = Math.round((s - whole) * 10);
  return `${formatClock(whole)}${ms ? `.${ms}` : ''}`;
};
const errText = (code) => (t(`err_${code}`) !== `err_${code}` ? t(`err_${code}`) : t('err_generic'));

export function openExportDialog({ tab, player, S, refreshFfmpeg, onMarks, onExported, saveSettings }) {
  const dlg = document.getElementById('exportDlg');
  const ex = S.settings.export;
  const enc = S.ffmpeg.encoders?.length ? S.ffmpeg.encoders : ['libx264'];
  const volumes = player.effectiveVolumes();
  const names = tab.media.audio.map((a, i) => a.title || a.lang || `${t('track')} ${i + 1}`);
  const mix = names.map((n, i) => `${n} ${Math.round(volumes[i] * 100)}%`).join(' · ');

  dlg.innerHTML = `
  <form method="dialog" class="dlg" id="xForm">
    <h2><svg><use href="#i-export"/></svg><span data-i18n="expTitle"></span></h2>
    <div class="mini" id="xMix"></div>
    <label class="check"><input type="checkbox" id="xClip"><span data-i18n="clipboardOnly"></span></label>
    <div class="row" id="xPathRow"><label data-i18n="path"></label><input type="text" id="xPath" spellcheck="false"><button type="button" class="btn" id="xBrowse" data-i18n="browse"></button></div>
    <div class="row"><label data-i18n="start"></label><input type="text" id="xStart" placeholder="0:00" spellcheck="false">
      <button type="button" class="icon sm" id="xStartNow" data-tip="fromPlayhead"><svg><use href="#i-in"/></svg></button></div>
    <div class="row"><label data-i18n="end"></label><input type="text" id="xEnd" placeholder="${formatClock(tab.media.duration)}" spellcheck="false">
      <button type="button" class="icon sm" id="xEndNow" data-tip="fromPlayhead"><svg><use href="#i-out"/></svg></button></div>
    <div class="row"><div class="seg" id="xMode">
      <button type="button" data-v="size" data-i18n="modeSize"></button>
      <button type="button" data-v="quality" data-i18n="modeQuality"></button>
      <button type="button" data-v="copy" data-i18n="modeCopy"></button></div></div>
    <div class="row" id="xSizeRow"><label data-i18n="targetSize"></label><input type="number" id="xSize" min="1" step="1">
      <div class="chips" id="xChips">${[10, 25, 50, 100].map((n) => `<button type="button" data-n="${n}">${n}</button>`).join('')}</div></div>
    <details><summary data-i18n="encoder"></summary>
      <div class="dlg" style="padding:12px 0 0">
        <div class="row"><label data-i18n="encoder"></label><select id="xEnc">${enc.map((e) => `<option>${e}</option>`).join('')}</select></div>
        <div class="row"><label data-i18n="audioKbps"></label><input type="number" id="xAk" min="32" max="512" step="32"></div>
        <label class="check"><input type="checkbox" id="xTwo"><span data-i18n="twoPass"></span></label>
        <label class="check"><input type="checkbox" id="xLoud"><span data-i18n="loudnorm"></span></label>
        <label class="check"><input type="checkbox" id="xDrop"><span data-i18n="dropMuted"></span></label>
        <label class="check"><input type="checkbox" id="xAlso"><span data-i18n="alsoClipboard"></span></label>
      </div></details>
    <div class="err" id="xErr"></div>
    <div class="progress" id="xProg" hidden><i></i></div>
    <div class="mini" id="xInfo"></div>
    <details id="xDetail" hidden><summary data-i18n="details"></summary><pre class="log" id="xLog"></pre></details>
    <div class="btns"><button type="button" class="btn" id="xClose" data-i18n="close"></button><button type="button" class="btn go" id="xGo" data-i18n="go"></button></div>
  </form>`;
  applyI18n(dlg);
  q(dlg, '#xMix').textContent = mix;

  const $ = (id) => q(dlg, `#${id}`);
  let mode = ex.mode;
  let watch = null;
  $('xPath').value = tab.exportPath ?? `${dirOf(tab.path)}\\${stem(tab.path)}_MIXED.mp4`;
  $('xStart').value = tab.markIn != null ? fmtPos(tab.markIn) : '';
  $('xEnd').value = tab.markOut != null ? fmtPos(tab.markOut) : '';
  $('xSize').value = ex.targetMB;
  $('xEnc').value = enc.includes(ex.encoder) ? ex.encoder : 'libx264';
  $('xAk').value = ex.audioKbps;
  $('xTwo').checked = ex.twoPass;
  $('xLoud').checked = ex.loudnorm;
  $('xDrop').checked = ex.dropMuted;
  $('xAlso').checked = ex.copyToClipboard;
  $('xClip').checked = false;

  const sync = () => {
    $('xPathRow').hidden = $('xClip').checked;
    for (const b of dlg.querySelectorAll('#xMode button')) b.classList.toggle('on', b.dataset.v === mode);
    $('xSizeRow').hidden = mode !== 'size';
    for (const b of dlg.querySelectorAll('#xChips button')) b.classList.toggle('on', +b.dataset.n === +$('xSize').value);
    $('xTwo').disabled = mode !== 'size' || $('xEnc').value !== 'libx264';
    $('xAlso').disabled = $('xClip').checked;
    $('xAk').disabled = false;
    $('xLoud').disabled = false;
    $('xEnc').disabled = mode === 'copy';
  };
  dlg.addEventListener('input', sync);
  dlg.addEventListener('click', (e) => {
    const m = e.target.closest('#xMode button');
    if (m) { mode = m.dataset.v; sync(); }
    const c = e.target.closest('#xChips button');
    if (c) { $('xSize').value = c.dataset.n; sync(); }
  });
  $('xStartNow').onclick = () => { $('xStart').value = fmtPos(player.time); };
  $('xEndNow').onclick = () => { $('xEnd').value = fmtPos(player.time); };
  $('xBrowse').onclick = async () => {
    const { path } = await post('/api/dialog/save', { dir: dirOf($('xPath').value || tab.path), name: `${stem(tab.path)}_MIXED.mp4` });
    if (path) $('xPath').value = path;
  };
  sync();

  const setErr = (msg, detail) => {
    $('xErr').textContent = msg ?? '';
    $('xDetail').hidden = !detail;
    $('xLog').textContent = detail ?? '';
  };

  const finish = () => {
    onMarks();
    dlg.close();
  };
  $('xClose').onclick = async () => {
    if (watch) { await watch.cancel(); watch.stop(); }
    // remember marks so the timeline shows them
    const s = readTime($('xStart')), e = readTime($('xEnd'));
    if (s.ok && e.ok) { tab.markIn = s.v; tab.markOut = e.v; }
    finish();
  };
  dlg.addEventListener('cancel', () => watch?.cancel());

  function readTime(input) {
    const v = input.value.trim();
    if (!v) return { ok: true, v: null };
    try { return { ok: true, v: parseTimeInput(v) }; } catch { return { ok: false }; }
  }

  $('xGo').onclick = async () => {
    setErr('');
    $('xInfo').textContent = '';
    const s = readTime($('xStart')), e = readTime($('xEnd'));
    if (!s.ok || !e.ok) return setErr(t('err_time'));
    if (s.v != null && e.v != null && s.v >= e.v) return setErr(t('err_range'));
    const sizeMB = Number($('xSize').value);
    if (mode === 'size' && !(sizeMB > 0)) return setErr(t('err_sizeNumber'));
    const clipboardOnly = $('xClip').checked;
    if (!clipboardOnly && !$('xPath').value.trim()) return setErr(t('err_pathMissing'));
    tab.markIn = s.v;
    tab.markOut = e.v;
    tab.exportPath = $('xPath').value.trim();

    const settingsPatch = {
      mode, targetMB: sizeMB > 0 ? sizeMB : ex.targetMB, encoder: $('xEnc').value, audioKbps: Number($('xAk').value) || 128,
      twoPass: $('xTwo').checked && !$('xTwo').disabled, loudnorm: $('xLoud').checked, dropMuted: $('xDrop').checked,
      copyToClipboard: $('xAlso').checked,
    };
    await saveSettings({ export: settingsPatch });

    $('xGo').disabled = true;
    $('xProg').hidden = false;
    const bar = q($('xProg'), 'i');
    try {
      const { jobId } = await post('/api/export', {
        path: tab.path, volumes: player.effectiveVolumes(), start: s.v, end: e.v, ...settingsPatch,
        outputPath: clipboardOnly ? null : $('xPath').value.trim(),
      });
      watch = watchJob(jobId, (j) => {
        bar.style.width = `${Math.round(j.progress * 100)}%`;
        $('xInfo').textContent = `${t(`phase_${j.message || 'encode'}`)} ${Math.round(j.progress * 100)}%`;
      });
      const job = await watch.promise;
      watch = null;
      if (job.status === 'done') {
        const r = job.result;
        const mb = (r.bytes / 1048576).toFixed(1);
        const lines = [`${t('done')}: ${mb} MB${r.targetBytes ? ` / ${(r.targetBytes / 1048576).toFixed(0)}` : ''}`];
        if (r.clipboard) lines.push(t('copied'));
        if (r.notice?.extChanged) lines.push(`${t('extChanged')} ${r.notice.extChanged}`);
        if (r.notice?.clipboardFailed) lines.push(`${t('clipFailed')}`);
        $('xInfo').textContent = lines.join(' · ');
        bar.style.width = '100%';
        onExported?.();
        if (r.kept) {
          $('xGo').textContent = t('reveal2');
          $('xGo').disabled = false;
          $('xGo').onclick = () => post('/api/reveal', { path: r.output });
        }
      } else if (job.status === 'cancelled') {
        $('xInfo').textContent = '';
        bar.style.width = '0%';
        $('xGo').disabled = false;
      } else {
        setErr(errText(job.error?.code), job.error?.detail);
        $('xGo').disabled = false;
        if (job.error?.code === 'ffmpeg-missing') await refreshFfmpeg();
      }
    } catch (err) {
      setErr(errText(err.code), err.detail);
      $('xGo').disabled = false;
    }
  };

  dlg.showModal();
}

export function openSettingsDialog({ S, saveSettings, onChange }) {
  const dlg = document.getElementById('settingsDlg');
  const st = S.settings;
  dlg.innerHTML = `
  <form method="dialog" class="dlg">
    <h2><svg><use href="#i-gear"/></svg><span data-i18n="setTitle"></span></h2>
    <div class="row"><label data-i18n="language"></label>
      <select id="sLang"><option value="auto">Auto</option><option value="en">English</option><option value="tr">Türkçe</option></select></div>
    <label class="check"><input type="checkbox" id="sWheel"><span data-i18n="wheel"></span></label>
    <div class="row"><label data-i18n="steps"></label>
      <span class="mini" data-i18n="stepVolume"></span><input type="number" id="sVol" min="1" max="25" style="max-width:70px">
      <span class="mini" data-i18n="stepRating"></span><input type="number" id="sRat" min="1" max="5" style="max-width:70px">
      <span class="mini" data-i18n="stepProgress"></span><input type="number" id="sProg" min="1" max="60" style="max-width:70px"></div>
    <h2 style="font-size:14px;margin-top:6px"><span data-i18n="keys"></span></h2>
    <div class="keys" id="sKeys"></div>
    <div class="err" id="sErr"></div>
    <div class="btns"><button type="button" class="btn" id="sReset" data-i18n="reset"></button><button type="button" class="btn go" id="sClose" data-i18n="close"></button></div>
  </form>`;
  applyI18n(dlg);
  const $ = (id) => q(dlg, `#${id}`);
  $('sLang').value = st.language;
  $('sWheel').checked = st.wheelOnSliders;
  $('sVol').value = st.steps.volume;
  $('sRat').value = st.steps.rating;
  $('sProg').value = st.steps.progress;

  const save = async () => {
    await saveSettings({
      language: $('sLang').value, wheelOnSliders: $('sWheel').checked,
      steps: { volume: +$('sVol').value, rating: +$('sRat').value, progress: +$('sProg').value },
    });
    onChange();
  };
  dlg.addEventListener('change', save);

  let capturing = null;
  const renderKeys = () => {
    const box = $('sKeys');
    box.replaceChildren();
    for (const a of ACTIONS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'key';
      b.title = t('clickChange');
      b.textContent = capturing === a ? t('pressKeys') : prettyChord(S.settings.bindings[a]);
      b.classList.toggle('rec', capturing === a);
      b.onclick = () => startCapture(a);
      const label = document.createElement('span');
      label.textContent = t(`act_${a}`);
      box.append(label, b);
    }
  };

  function startCapture(action) {
    capturing = action;
    $('sErr').textContent = '';
    renderKeys();
    const onKey = async (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') return stop();
      const chord = chordFromEvent(e);
      if (!chord) return; // bare modifier: keep waiting for the real key
      const v = validateChord(chord, S.settings.bindings, action);
      if (!v.ok) {
        $('sErr').textContent = v.reason === 'conflict' ? `${t('usedBy')} ${t(`act_${v.with}`)}` : t('badKey');
        return stop();
      }
      await saveSettings({ bindings: { ...S.settings.bindings, [action]: chord } });
      stop();
    };
    const stop = () => {
      window.removeEventListener('keydown', onKey, true);
      capturing = null;
      renderKeys();
    };
    window.addEventListener('keydown', onKey, true);
  }

  $('sReset').onclick = async () => { await saveSettings({ bindings: { ...DEFAULT_BINDINGS } }); renderKeys(); };
  $('sClose').onclick = () => dlg.close();
  renderKeys();
  dlg.showModal();
}
