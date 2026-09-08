'use client'

import { useEntrance, type EntranceType } from '@/lib/motion'
import { cn } from '@/lib/cn'

/**
 * Wraps a section in one of the site's entrances.
 *
 * The point is what it lets the *children* be: server components. A section
 * that needs an entrance would otherwise have to be a client component in its
 * entirety, dragging all of its markup and product data into the hydration
 * pass. Here only this wrapper hydrates; everything inside it is rendered on
 * the server and never shipped as JSX.
 */
export function Reveal({
  as: Tag = 'section',
  type,
  selector = '[data-reveal]',
  stagger,
  className,
  children,
  ...rest
}: {
  as?: 'section' | 'div'
  type: EntranceType
  /** Which descendants stagger in. Defaults to anything marked `data-reveal`. */
  selector?: string
  stagger?: number
  className?: string
  children: React.ReactNode
} & React.HTMLAttributes<HTMLElement>) {
  const ref = useEntrance<HTMLElement>(type, { selector, stagger })

  return (
    <Tag ref={ref as React.RefObject<never>} data-animate className={cn(className)} {...rest}>
      {children}
    </Tag>
  )
}
