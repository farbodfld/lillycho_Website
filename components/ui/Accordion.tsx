import { cn } from '@/lib/cn'

/** Sections that open in place: the browser's own `<details>`, nothing added. */

export interface AccordionItem {
  questionFa: string
  answerFa: string
}

export function Accordion({ items, className }: { items: readonly AccordionItem[]; className?: string }) {
  return (
    <div className={cn('border-b border-line', className)}>
      {items.map((item) => (
        <Disclosure key={item.questionFa} titleFa={item.questionFa}>
          <p>{item.answerFa}</p>
        </Disclosure>
      ))}
    </div>
  )
}

export function Disclosure({
  titleFa,
  open,
  children,
}: {
  titleFa: string
  open?: boolean
  children: React.ReactNode
}) {
  return (
    <details open={open} className="group border-t border-line">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2.5 py-3 font-bold text-strong transition-colors hover:text-brand [&::-webkit-details-marker]:hidden">
        <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden className="shrink-0 transition-transform group-open:-rotate-90">
          <path d="M9 0v10L0 5z" />
        </svg>
        {titleFa}
      </summary>
      <div className="pb-5 leading-loose">{children}</div>
    </details>
  )
}
