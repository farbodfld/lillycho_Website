import { cn } from '@/lib/cn'

/** Questions that open in place: the browser's own `<details>`, nothing added. */

export interface AccordionItem {
  questionFa: string
  answerFa: string
}

export function Accordion({ items, className }: { items: readonly AccordionItem[]; className?: string }) {
  return (
    <div className={cn('border-b border-line', className)}>
      {items.map((item) => (
        <details key={item.questionFa} className="group border-t border-line">
          <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2.5 py-3 font-bold text-strong transition-colors hover:text-brand [&::-webkit-details-marker]:hidden">
            <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden className="shrink-0 transition-transform group-open:-rotate-90">
              <path d="M9 0v10L0 5z" />
            </svg>
            {item.questionFa}
          </summary>
          <p className="pb-5 leading-loose">{item.answerFa}</p>
        </details>
      ))}
    </div>
  )
}
