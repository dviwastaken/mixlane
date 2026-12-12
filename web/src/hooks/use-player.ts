import { useSyncExternalStore } from 'react'
import { player } from '@/player/instance'
import type { MixPlayer, PlayerEventType } from '@/player/MixPlayer'

const ALL: PlayerEventType[] = ['time', 'state', 'rate', 'loaded', 'videoerror', 'ended']

/**
 * Read something from the player and re-render when it changes.
 * `select` must return a primitive (the snapshot is compared with ===).
 */
export function usePlayer<T extends string | number | boolean | null>(select: (p: MixPlayer) => T, events: PlayerEventType[] = ALL): T {
  return useSyncExternalStore(
    (cb) => {
      const offs = events.map((e) => player.on(e, cb))
      return () => offs.forEach((off) => off())
    },
    () => select(player),
  )
}
