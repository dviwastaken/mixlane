import type { ButtonHTMLAttributes } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

interface KeyProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** tooltip and accessible name: icon-only buttons carry no visible text */
  tip: string
  /** pressed look; also sets aria-pressed */
  on?: boolean
  /** show the small status LED (lit when `on`) */
  led?: boolean
  size?: 'md' | 'sm'
  wide?: boolean
  light?: boolean
}

/** A tactile console key: icon, tooltip, optional LED. */
export function Key({ tip, on, led, size = 'md', wide, light, className, children, ...rest }: KeyProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={tip}
          aria-pressed={on}
          className={cn('key', size === 'sm' && 'sm', wide && 'wide', light && 'light', on && 'on', className)}
          {...rest}
        >
          {children}
          {led && <span className="led" aria-hidden />}
        </button>
      </TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  )
}
