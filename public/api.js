const token = document.querySelector('meta[name=mixlane-token]')?.content ?? '';

export class ApiError extends Error {
  constructor(code, message, detail) {
    super(message ?? code);
    this.code = code;
    this.detail = detail ?? null;
  }
}

export async function api(method, path, body) {
  const res = await fetch(path, {
    method,
    headers: { 'x-mixlane-token': token, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error?.code ?? 'http', data.error?.message, data.error?.detail);
  return data;
}

export const get = (p) => api('GET', p);
export const post = (p, b = {}) => api('POST', p, b);

/** Media/cache URLs carry the token in the query because <video>/<audio> cannot set headers. */
export const mediaUrl = (path) => `/media?path=${encodeURIComponent(path)}&t=${token}`;
export const cacheUrl = (key, file) => `/cache/${key}/${file}?t=${token}`;

/**
 * Poll a job until it finishes. onProgress(job) fires on every poll.
 * `handle.cancel()` asks the server to stop it. Resolves the finished job, never throws on job failure
 * (check job.status / job.error) so callers can show the reason.
 */
export function watchJob(jobId, onProgress) {
  let stopped = false;
  const promise = (async () => {
    for (;;) {
      const job = await get(`/api/job/${jobId}`);
      onProgress?.(job);
      if (job.status !== 'running' || stopped) return job;
      await new Promise((r) => setTimeout(r, 250));
    }
  })();
  return {
    promise,
    cancel: () => post(`/api/job/${jobId}/cancel`).catch(() => {}),
    stop: () => { stopped = true; },
  };
}
