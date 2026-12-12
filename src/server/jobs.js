import { randomUUID } from 'node:crypto';

/**
 * Tiny in-memory job runner for ffmpeg work.
 * run(ctx) gets { setProgress(0..1), setMessage(s), signal } and returns the job result.
 */
export class Jobs {
  #jobs = new Map();

  start(kind, run, { key } = {}) {
    if (key) {
      const same = [...this.#jobs.values()].find((j) => j.key === key && j.status === 'running');
      if (same) return same.id;
    }
    const ac = new AbortController();
    const job = {
      id: randomUUID(), kind, key, status: 'running', progress: 0, message: '',
      result: null, error: null, startedAt: Date.now(), abort: ac,
    };
    this.#jobs.set(job.id, job);
    this.#prune();
    const ctx = {
      signal: ac.signal,
      setProgress: (p) => (job.progress = Math.max(0, Math.min(1, p))),
      setMessage: (m) => (job.message = m),
    };
    Promise.resolve()
      .then(() => {
        if (ac.signal.aborted) throw new Error('cancelled');
        return run(ctx);
      })
      .then((result) => {
        if (ac.signal.aborted) job.status = 'cancelled';
        else {
          job.status = 'done';
          job.progress = 1;
          job.result = result ?? null;
        }
      })
      .catch((err) => {
        job.status = ac.signal.aborted ? 'cancelled' : 'error';
        job.error = { code: err?.code ?? err?.message ?? 'error', message: err?.message ?? String(err), detail: err?.detail ?? null };
      });
    return job.id;
  }

  get(id) {
    const j = this.#jobs.get(id);
    if (!j) return null;
    const { abort, ...pub } = j;
    return pub;
  }

  cancel(id) {
    const j = this.#jobs.get(id);
    if (!j || j.status !== 'running') return false;
    j.abort.abort();
    return true;
  }

  #prune() {
    const old = Date.now() - 30 * 60_000;
    for (const [id, j] of this.#jobs) if (j.status !== 'running' && j.startedAt < old) this.#jobs.delete(id);
  }
}

export class JobError extends Error {
  constructor(code, detail = null) {
    super(code);
    this.code = code;
    this.detail = detail;
  }
}
