'use client'

/**
 * Accordion built on native `<details>`, so keyboard support, screen-reader
 * semantics and find-in-page all work without being reimplemented. The only
 * thing added is the open/close height animation, which is skipped entirely
 * under reduced motion.
 */

import { useRef } from 'react'
import { DURATION, EASE, prefersReducedMotion } from '@/lib/motion'
import { cn } from '@/lib/cn'

export interface AccordionItem {
  questionFa: string
  answerFa: string
}

export function Accordion({ items, className }: { items: readonly AccordionItem[]; className?: string }) {
  return (
    <div className={cn('divide-y divide-lilac/15 border-y border-lilac/15', className)}>
      {items.map((item) => (
        <AccordionRow key={item.questionFa} item={item} />
      ))}
    </div>
  )
}

function AccordionRow({ item }: { item: AccordionItem }) {
  const detailsRef = useRef<HTMLDetailsElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const animating = useRef(false)

  const onToggleClick = (event: React.MouseEvent) => {
    const details = detailsRef.current
    const body = bodyRef.current
    if (!details || !body || prefersReducedMotion()) return

    event.preventDefault()
    if (animating.current) return
    animating.current = true

    const open = details.open
    const height = body.scrollHeight

    if (!open) details.open = true

    const animation = body.animate(
      open
        ? [{ height: `${height}px`, opacity: 1 }, { height: '0px', opacity: 0 }]
        : [{ height: '0px', opacity: 0 }, { height: `${height}px`, opacity: 1 }],
      { duration: (open ? DURATION.medium : DURATION.slow) * 1000 * 0.7, easing: open ? EASE.exit : EASE.enter },
    )

    animation.onfinish = () => {
      details.open = !open
      animating.current = false
    }
  }

  return (
    <details ref={detailsRef} className="group">
      <summary
        onClick={onToggleClick}
        className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 text-start text-base text-cream transition-colors hover:text-gold [&::-webkit-details-marker]:hidden"
      >
        {item.questionFa}
        <span
          aria-hidden
          className="grid size-7 shrink-0 place-items-center border border-lilac/40 text-lilac transition-transform duration-300 group-open:rotate-45"
        >
          +
        </span>
      </summary>
      <div ref={bodyRef} className="overflow-hidden">
        <p className="pb-6 text-base leading-loose text-mauve">{item.answerFa}</p>
      </div>
    </details>
  )
}
