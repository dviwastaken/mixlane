import { act, renderHook, waitFor } from '@testing-library/react'
import { useJob } from './use-job'
import type { Job } from '@/lib/types'

const job = (status: Job['status'], progress: number): Job => ({ id: 'j', kind: 'proxy', status, progress, message: '', result: null, error: null, startedAt: 0 })
afterEach(() => vi.unstubAllGlobals())

it('follows a job to the end and exposes progress and busy', async () => {
  const seq = [job('running', 0.25), job('running', 0.75), job('done', 1)]
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => seq.shift() ?? job('done', 1) })))
  const { result } = renderHook(() => useJob())
  expect(result.current.busy).toBe(false)

  let finished: Job | undefined
  await act(async () => {
    finished = await result.current.run('j')
  })
  expect(finished?.status).toBe('done')
  expect(result.current.progress).toBe(1)
  expect(result.current.busy).toBe(false)
})

it('cancel asks the server to stop the running job', async () => {
  const urls: string[] = []
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    urls.push(url)
    return { ok: true, json: async () => (url.endsWith('/cancel') ? { ok: true } : job('running', 0.1)) }
  }))
  const { result, unmount } = renderHook(() => useJob())
  act(() => { void result.current.run('j') })
  await waitFor(() => expect(result.current.busy).toBe(true))
  await act(async () => { await result.current.cancel() })
  expect(urls).toContain('/api/job/j/cancel')
  unmount()
})
