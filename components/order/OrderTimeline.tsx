import type { Order } from '@prisma/client'
import { formatTehran } from '@/lib/format'
import { statusLabelFa } from '@/lib/order-status'
import { cn } from '@/lib/cn'

/**
 * Where the order has got to, and when each step happened.
 *
 * Only the happy path is drawn as a track — a cancelled or refunded order says
 * so plainly instead, because showing it as "stuck at step two" would be a lie
 * about what happened. Looking at a receipt is a step only for a bank transfer.
 */
const TRACK = ['PENDING_PAYMENT', 'PAYMENT_REVIEW', 'PAID', 'PREPARING', 'SHIPPED', 'DELIVERED']

export function OrderTimeline({
  order,
  byTransfer,
}: {
  order: Pick<Order, 'status' | 'createdAt' | 'paidAt' | 'shippedAt' | 'deliveredAt'>
  byTransfer: boolean
}) {
  const { status } = order
  if (status === 'CANCELLED' || status === 'REFUNDED') {
    return (
      <p className="mt-6 rounded-2xl border border-danger px-4 py-3 text-sm text-danger">
        این سفارش {statusLabelFa(status)}.
      </p>
    )
  }

  const track = byTransfer ? TRACK : TRACK.filter((step) => step !== 'PAYMENT_REVIEW')
  const current = track.indexOf(status)
  const times: Record<string, Date | null> = {
    PENDING_PAYMENT: order.createdAt,
    PAID: order.paidAt,
    SHIPPED: order.shippedAt,
    DELIVERED: order.deliveredAt,
  }

  return (
    <ol className="mt-8 rounded-tile bg-surface px-5 py-5 sm:px-6" aria-label="مراحل سفارش">
      {track.map((step, index) => {
        const done = index < current || status === 'DELIVERED'
        const now = index === current && !done
        const time = index <= current ? times[step] : null
        return (
          <li key={step} aria-current={index === current ? 'step' : undefined} className="relative flex gap-3.5 pb-5 last:pb-0">
            {index < track.length - 1 && (
              <span aria-hidden className={cn('absolute start-[0.6875rem] top-6 bottom-0 w-0.5', done ? 'bg-violet' : 'bg-line')} />
            )}
            <span
              aria-hidden
              className={cn(
                'relative grid size-6 shrink-0 place-items-center rounded-full border-2',
                done ? 'border-violet bg-violet text-white' : now ? 'border-violet' : 'border-line',
              )}
            >
              {done && (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12.5 10 17.5 19.5 7" />
                </svg>
              )}
              {now && <span className="size-2.5 rounded-full bg-violet" />}
            </span>
            <div className={cn('text-sm leading-6', index <= current ? 'text-strong' : 'text-soft', index === current && 'font-bold')}>
              {step === 'PENDING_PAYMENT' && current > 0 ? 'سفارش ثبت شد' : statusLabelFa(step)}
              {time && (
                <time dateTime={time.toISOString()} className="block text-2xs font-normal text-soft">
                  {formatTehran(time, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}
                </time>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
