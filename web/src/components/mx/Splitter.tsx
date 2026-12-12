import type { useSplitter } from '@/hooks/use-splitter'
import { cn } from '@/lib/utils'

type Handle = ReturnType<typeof useSplitter>

/** The draggable edge between two panes. */
export function Splitter({ axis, split, label, className }: { axis: 'x' | 'y'; split: Pick<Handle, 'handle' | 'drag'>; label: string; className?: string }) {
  return <div aria-label={label} {...split.handle} className={cn('splitter', axis === 'x' ? 'v' : 'h', split.drag && 'drag', className)} />
}
