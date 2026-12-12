import fs from 'node:fs';
import path from 'node:path';
import { dataDir } from './paths.js';
import { mergeBindings } from '../core/keybinds.js';

export const DEFAULTS = {
  language: 'auto', // auto | en | tr
  roots: [],
  bindings: {},
  autoplay: 'off', // off | forward | backward
  steps: { volume: 5, rating: 1, progress: 5 }, // mouse-wheel steps
  wheelOnSliders: true,
  recent: [],
  export: {
    mode: 'size', targetMB: 25, encoder: 'libx264', audioKbps: 128,
    twoPass: false, loudnorm: false, dropMuted: true, copyToClipboard: false,
  },
};

const clamp = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d);
const oneOf = (v, list, d) => (list.includes(v) ? v : d);

/** Coerce arbitrary JSON into a valid settings object. */
export function sanitize(raw = {}) {
  const e = { ...DEFAULTS.export, ...(raw.export ?? {}) };
  return {
    language: oneOf(raw.language, ['auto', 'en', 'tr'], DEFAULTS.language),
    roots: Array.isArray(raw.roots) ? [...new Set(raw.roots.filter((r) => typeof r === 'string' && r))] : [],
    bindings: mergeBindings(raw.bindings ?? {}),
    autoplay: oneOf(raw.autoplay, ['off', 'forward', 'backward'], 'off'),
    steps: {
      volume: clamp(raw.steps?.volume, 1, 25, 5),
      rating: clamp(raw.steps?.rating, 1, 5, 1),
      progress: clamp(raw.steps?.progress, 1, 60, 5),
    },
    wheelOnSliders: raw.wheelOnSliders !== false,
    recent: Array.isArray(raw.recent) ? raw.recent.filter((r) => typeof r === 'string').slice(0, 30) : [],
    export: {
      mode: oneOf(e.mode, ['size', 'quality', 'copy'], 'size'),
      targetMB: clamp(e.targetMB, 1, 100000, 25),
      encoder: oneOf(e.encoder, ['libx264', 'h264_nvenc', 'h264_qsv', 'h264_amf'], 'libx264'),
      audioKbps: clamp(e.audioKbps, 32, 512, 128),
      twoPass: !!e.twoPass,
      loudnorm: !!e.loudnorm,
      dropMuted: e.dropMuted !== false,
      copyToClipboard: !!e.copyToClipboard,
    },
  };
}

export class SettingsStore {
  constructor(file = path.join(dataDir(), 'settings.json')) {
    this.file = file;
    this.value = this.#load();
  }

  #load() {
    try {
      return sanitize(JSON.parse(fs.readFileSync(this.file, 'utf8')));
    } catch {
      return sanitize({});
    }
  }

  get() {
    return this.value;
  }

  update(patch) {
    this.value = sanitize({ ...this.value, ...patch, export: { ...this.value.export, ...(patch.export ?? {}) },
      steps: { ...this.value.steps, ...(patch.steps ?? {}) } });
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.value, null, 2));
    fs.renameSync(tmp, this.file);
    return this.value;
  }

  pushRecent(p) {
    const recent = [p, ...this.value.recent.filter((r) => r !== p)].slice(0, 30);
    return this.update({ recent });
  }
}
