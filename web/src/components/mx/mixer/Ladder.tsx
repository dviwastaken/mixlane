import { SEGMENTS } from './meter'

/** The LED column. Segments are lit by Mixer's animation loop through the registered element, not by React state. */
export function Ladder({ register }: { register: (el: HTMLDivElement | null) => void }) {
  return (
    <div ref={register} className="ladder" aria-hidden>
      {Array.from({ length: SEGMENTS }, (_, k) => (
        <i key={k} />
      ))}
    </div>
  )
}
