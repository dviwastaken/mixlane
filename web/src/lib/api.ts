import type { Job } from './types'

/** Per-launch token the server puts in index.html; every API and media request needs it. */
export const token = (): string =>
  document.querySelector<HTMLMetaElement>('meta[name="mixlane-token"]')?.content ?? ''

export class ApiError extends Error {
  code: string
  detail: unknown
  constructor(code: string, message?: string, detail?: unknown) {
    super(message ?? code)
    this.code = code
    this.detail = detail ?? null
  }
}

export async function api<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: { 'x-mixlane-token': token(), ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(data.error?.code ?? 'http', data.error?.message, data.error?.detail)
  return data as T
}

export const get = <T = unknown>(path: string) => api<T>('GET', path)
export const post = <T = unknown>(path: string, body: unknown = {}) => api<T>('POST', path, body)
export const put = <T = unknown>(path: string, body: unknown = {}) => api<T>('PUT', path, body)

/** Media/cache URLs carry the token in the query because <video>/<audio> cannot set headers. */
export const mediaUrl = (path: string) => `/media?path=${encodeURIComponent(path)}&t=${token()}`
export const cacheUrl = (key: string, file: string) => `/cache/${key}/${file}?t=${token()}`

export interface JobWatch<R> {
  /** Resolves the finished job. Never rejects on job failure (check status / error). */
  promise: Promise<Job<R>>
  cancel: () => Promise<void>
  /** Stop polling; the promise resolves with the last job seen. */
  stop: () => void
}

/**
 * Poll a job until it leaves `running`. onProgress fires on every poll while watching. The first polls come quickly,
 * then ever slower up to `intervalMs`: splitting tracks is often done in a tenth of a second.
 */
export function watchJob<R = unknown>(jobId: string, onProgress?: (job: Job<R>) => void, intervalMs = 250): JobWatch<R> {
  let stopped = false
  let pause = Math.min(20, intervalMs)
  const promise = (async () => {
    for (;;) {
      const job = await get<Job<R>>(`/api/job/${jobId}`)
      if (!stopped) onProgress?.(job)
      if (job.status !== 'running' || stopped) return job
      await new Promise((r) => setTimeout(r, pause))
      pause = Math.min(intervalMs, pause * 1.5)
      if (stopped) return job // no further request once stopped
    }
  })()
  return {
    promise,
    cancel: () => post(`/api/job/${jobId}/cancel`).then(() => {}, () => {}),
    stop: () => {
      stopped = true
    },
  }
}
