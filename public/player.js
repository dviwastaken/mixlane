/**
 * Multi-track player. The <video> element is the clock and shows the picture;
 * every audio track is its own <audio> element routed through a Web Audio gain,
 * so each one has an independent volume (0..2) and the sum goes through a limiter.
 * A clip with a single audio track just uses the video element's own sound.
 */
const SYNC_MS = 200;
const DRIFT_S = 0.15;

export class MixPlayer extends EventTarget {
  constructor(video) {
    super();
    this.video = video;
    this.ctx = null;
    this.audios = [];
    this.gains = [];
    this.analysers = [];
    this.vols = [];
    this.muted = [];
    this.solo = [];
    this.rate = 1;
    this.mode = 'none'; // none | single | multi
    this.videoOk = true;
    this.hasVideo = false;
    this.playing = false;
    this.mediaDuration = 0;
    this.timer = null;
    this.vSrc = null;

    const v = video;
    v.addEventListener('timeupdate', () => this.#emit('time'));
    v.addEventListener('ended', () => this.#ended());
    v.addEventListener('waiting', () => this.audios.forEach((a) => a.pause()));
    v.addEventListener('playing', () => this.playing && this.#resumeAudios());
    v.addEventListener('error', () => {
      if (!v.getAttribute('src')) return;
      this.videoOk = false;
      this.#emit('videoerror');
    });
  }

  #emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  #ensureCtx() {
    if (this.ctx) return;
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain();
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -3;
    lim.knee.value = 0;
    lim.ratio.value = 20;
    lim.attack.value = 0.003;
    lim.release.value = 0.1;
    this.master.connect(lim).connect(ctx.destination);
    this.vSrc = ctx.createMediaElementSource(this.video);
  }

  get time() {
    if (this.videoOk && this.hasVideo) return this.video.currentTime || 0;
    return this.audios[0]?.currentTime ?? 0;
  }

  get duration() {
    return this.mediaDuration || this.video.duration || 0;
  }

  get trackCount() {
    return this.gains.length;
  }

  #clearGraph() {
    this.pause();
    for (const a of this.audios) {
      a.removeAttribute('src');
      a.load();
    }
    this.audios = [];
    try { this.vSrc?.disconnect(); } catch { /* not connected */ }
    for (const n of [...this.gains, ...this.analysers]) n.disconnect();
    this.gains = [];
    this.analysers = [];
  }

  /**
   * media: probe result. videoUrl: string or null (audio-only). trackUrls: urls of extracted
   * audio files (one per audio stream) or null to use the video element's own sound.
   */
  async load({ media, videoUrl, trackUrls, volumes, muted, solo }) {
    this.#clearGraph();
    this.#ensureCtx();
    const n = media.audio.length;
    this.mediaDuration = media.duration;
    this.hasVideo = !!videoUrl;
    this.videoOk = !!videoUrl;
    this.vols = Array.from({ length: n }, (_, i) => volumes?.[i] ?? 1);
    this.muted = Array.from({ length: n }, (_, i) => !!muted?.[i]);
    this.solo = Array.from({ length: n }, (_, i) => !!solo?.[i]);

    const wire = (source, i) => {
      const g = this.ctx.createGain();
      const an = this.ctx.createAnalyser();
      an.fftSize = 512;
      an.smoothingTimeConstant = 0.6;
      source.connect(g).connect(an).connect(this.master);
      this.gains[i] = g;
      this.analysers[i] = an;
    };

    if (trackUrls) {
      this.mode = 'multi';
      this.video.muted = true;
      trackUrls.forEach((url, i) => {
        const a = new Audio();
        a.preload = 'auto';
        a.src = url;
        a.playbackRate = this.rate;
        a.addEventListener('error', () => this.#emit('trackerror', i));
        if (i === 0 && !videoUrl) a.addEventListener('ended', () => this.#ended());
        wire(this.ctx.createMediaElementSource(a), i);
        this.audios.push(a);
      });
    } else {
      this.mode = 'single';
      this.video.muted = false;
      if (n > 0) wire(this.vSrc, 0);
    }
    this.#applyGains(true);

    if (videoUrl) {
      this.video.src = videoUrl;
      this.video.playbackRate = this.rate;
      this.video.load();
      await new Promise((resolve) => {
        const done = () => { cleanup(); resolve(); };
        const cleanup = () => ['loadeddata', 'error'].forEach((ev) => this.video.removeEventListener(ev, done));
        ['loadeddata', 'error'].forEach((ev) => this.video.addEventListener(ev, done, { once: true }));
      });
    } else {
      this.video.removeAttribute('src');
      this.video.load();
    }
    this.#emit('loaded');
  }

  unload() {
    this.#clearGraph();
    this.video.removeAttribute('src');
    this.video.load();
    this.mode = 'none';
    this.hasVideo = false;
    this.mediaDuration = 0;
  }

  #effective() {
    const anySolo = this.solo.some(Boolean);
    return this.vols.map((v, i) => (this.muted[i] || (anySolo && !this.solo[i]) ? 0 : v));
  }

  /** Linear gain per track as currently heard (what an export should reproduce). */
  effectiveVolumes() {
    return this.#effective();
  }

  #applyGains(immediate = false) {
    if (!this.ctx) return;
    const eff = this.#effective();
    this.gains.forEach((g, i) => {
      if (immediate) g.gain.value = eff[i];
      else g.gain.setTargetAtTime(eff[i], this.ctx.currentTime, 0.012);
    });
  }

  setVolume(i, v) {
    this.vols[i] = Math.max(0, Math.min(2, v));
    this.#applyGains();
  }

  setMuted(i, on) {
    this.muted[i] = on;
    this.#applyGains();
  }

  setSolo(i, on) {
    this.solo[i] = on;
    this.#applyGains();
  }

  /** 0..1 peak level of a track, for the meters. */
  level(i) {
    const an = this.analysers[i];
    if (!an) return 0;
    const buf = (this._buf ??= new Float32Array(512));
    an.getFloatTimeDomainData(buf);
    let peak = 0;
    for (let k = 0; k < buf.length; k++) peak = Math.max(peak, Math.abs(buf[k]));
    return Math.min(1, peak);
  }

  setRate(r) {
    this.rate = Math.max(0.25, Math.min(3, r));
    this.video.playbackRate = this.rate;
    this.audios.forEach((a) => (a.playbackRate = this.rate));
    this.#emit('rate');
  }

  get paused() {
    return !this.playing;
  }

  async play() {
    if (this.mode === 'none') return;
    await this.ctx.resume();
    this.playing = true;
    if (this.videoOk && this.hasVideo) {
      try {
        await this.video.play();
      } catch (e) {
        if (e.name !== 'AbortError') { this.playing = false; this.#emit('videoerror'); return; }
      }
    }
    this.#resumeAudios();
    clearInterval(this.timer);
    this.timer = setInterval(() => this.#sync(), SYNC_MS);
    this.#emit('state');
  }

  pause() {
    this.playing = false;
    clearInterval(this.timer);
    this.video.pause();
    this.audios.forEach((a) => a.pause());
    this.#emit('state');
  }

  toggle() {
    return this.playing ? this.pause() : this.play();
  }

  #resumeAudios() {
    const t = this.time;
    for (const a of this.audios) {
      if (this.hasVideo && this.videoOk) a.currentTime = t;
      a.playbackRate = this.rate;
      a.play().catch(() => {});
    }
  }

  #sync() {
    if (!this.playing) return;
    const master = this.videoOk && this.hasVideo ? this.video : this.audios[0];
    if (!master) return;
    const t = master.currentTime;
    for (const a of this.audios) {
      if (a === master) continue;
      if (Math.abs(a.currentTime - t) > DRIFT_S) a.currentTime = t;
      if (a.paused && !master.paused) a.play().catch(() => {});
    }
    if (!this.hasVideo || !this.videoOk) this.#emit('time');
  }

  seek(t) {
    const dur = this.duration;
    t = Math.max(0, dur ? Math.min(dur, t) : t);
    if (this.hasVideo && this.videoOk) this.video.currentTime = t;
    this.audios.forEach((a) => (a.currentTime = t));
    this.#emit('time');
  }

  #ended() {
    this.audios.forEach((a) => a.pause());
    clearInterval(this.timer);
    this.playing = false;
    this.#emit('state');
    this.#emit('ended');
  }
}
