import type { Tab } from '@/store/tabs'

interface MixState {
  time: number
  vols: readonly number[]
  muted: readonly boolean[]
  solo: readonly boolean[]
}

/** What a tab remembers about the live mix, taken when the user switches away from it. */
export function snapshotMix(p: MixState): Pick<Tab, 'position' | 'volumes' | 'muted' | 'solo'> {
  return { position: p.time, volumes: [...p.vols], muted: [...p.muted], solo: [...p.solo] }
}
