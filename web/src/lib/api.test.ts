import { ApiError, api, cacheUrl, mediaUrl, post, watchJob } from './api'
import type { Job } from './types'

beforeEach(() => {
  document.head.innerHTML = '<meta name="mixlane-token" content="abc">'
})
afterEach(() => vi.unstubAllGlobals())

const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body })

describe('api', () => {
  it('sends the token, and JSON only when there is a body', async () => {
    const f = vi.fn().mockResolvedValue(reply(200, { ok: true }))
    vi.stubGlobal('fetch', f)
    await api('GET', '/api/state')
    await post('/api/open', { path: 'x' })
    expect(f.mock.calls[0][1]).toEqual({ method: 'GET', headers: { 'x-mixlane-token': 'abc' }, body: undefined })
    expect(f.mock.calls[1][1]).toMatchObject({ headers: { 'x-mixlane-token': 'abc', 'content-type': 'application/json' }, body: '{"path":"x"}' })
  })

  it('turns an error answer into an ApiError with code, message and detail', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply(403, { error: { code: 'path-not-allowed', message: 'no', detail: { a: 1 } } })))
    const err = await api('POST', '/api/open', { path: 'x' }).catch((e) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err).toMatchObject({ code: 'path-not-allowed', message: 'no', detail: { a: 1 } })
  })

  it('falls back to a generic code when the body is not JSON', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 502, json: async () => { throw new Error('x') } }))
    await expect(api('GET', '/x')).rejects.toMatchObject({ code: 'http' })
  })

  it('media and cache urls carry the token in the query', () => {
    expect(mediaUrl('C:\\a b\\c.mp4')).toBe('/media?path=C%3A%5Ca%20b%5Cc.mp4&t=abc')
    expect(cacheUrl('0123456789abcdef', '0.webm')).toBe('/cache/0123456789abcdef/0.webm?t=abc')
  })
})

describe('watchJob', () => {
  const job = (status: Job['status'], progress: number): Job => ({ id: 'j', kind: 'tracks', status, progress, message: '', result: null, error: null, startedAt: 0 })

  it('polls until the job leaves running and reports every poll', async () => {
    const seq = [job('running', 0.1), job('running', 0.6), job('done', 1)]
    vi.stubGlobal('fetch', vi.fn(async () => reply(200, seq.shift())))
    const seen: number[] = []
    const done = await watchJob('j', (j) => seen.push(j.progress), 1).promise
    expect(done.status).toBe('done')
    expect(seen).toEqual([0.1, 0.6, 1])
  })

  it('a failed job resolves instead of rejecting', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply(200, { ...job('error', 0.3), error: { code: 'ffmpeg-failed', message: 'x', detail: 'stderr' } })))
    const done = await watchJob('j', undefined, 1).promise
    expect(done).toMatchObject({ status: 'error', error: { code: 'ffmpeg-failed', detail: 'stderr' } })
  })

  it('stop() ends polling and silences progress callbacks', async () => {
    const f = vi.fn(async () => reply(200, job('running', 0.5)))
    vi.stubGlobal('fetch', f)
    const seen: number[] = []
    const w = watchJob('j', (j) => seen.push(j.progress), 1)
    await vi.waitFor(() => expect(seen.length).toBeGreaterThan(0))
    w.stop()
    const last = await w.promise
    expect(last.status).toBe('running')
    const polls = f.mock.calls.length
    const shown = seen.length
    await new Promise((r) => setTimeout(r, 30))
    expect(f.mock.calls.length).toBe(polls)
    expect(seen.length).toBe(shown)
  })

  it('cancel() POSTs to the cancel route and never throws', async () => {
    const f = vi.fn(async (url: string) => (url.endsWith('/cancel') ? Promise.reject(new Error('offline')) : reply(200, job('running', 0.1))))
    vi.stubGlobal('fetch', f)
    const w = watchJob('abc', undefined, 1)
    await expect(w.cancel()).resolves.toBeUndefined()
    expect(f.mock.calls.some((c) => c[0] === '/api/job/abc/cancel')).toBe(true)
    w.stop()
    await w.promise
  })
})
