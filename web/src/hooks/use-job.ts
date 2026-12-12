import { useCallback, useEffect, useRef, useState } from 'react'
import { watchJob, type JobWatch } from '@/lib/api'
import type { Job } from '@/lib/types'

/**
 * Follows one server job at a time: `run(jobId)` polls it, `cancel()` asks the server to stop it.
 * Leaving the component stops polling. `run` resolves the finished job (done, error or cancelled).
 */
export function useJob<R = unknown>() {
  const [job, setJob] = useState<Job<R> | null>(null)
  const watch = useRef<JobWatch<R> | null>(null)

  useEffect(() => () => watch.current?.stop(), [])

  const run = useCallback(async (jobId: string): Promise<Job<R>> => {
    watch.current?.stop()
    const w = watchJob<R>(jobId, setJob)
    watch.current = w
    const done = await w.promise
    if (watch.current === w) watch.current = null
    return done
  }, [])

  const cancel = useCallback(() => watch.current?.cancel(), [])
  const reset = useCallback(() => {
    watch.current?.stop()
    watch.current = null
    setJob(null)
  }, [])

  return { job, progress: job?.progress ?? 0, busy: job?.status === 'running', run, cancel, reset }
}
