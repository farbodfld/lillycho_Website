import { statusLabelFa } from '@/lib/order-status'
import { cn } from '@/lib/cn'

/**
 * Where the order has got to.
 *
 * Only the happy path is drawn as a track — a cancelled or refunded order says
 * so plainly instead, because showing it as "stuck at step two" would be a lie
 * about what happened. Looking at a receipt is a step only for a bank transfer.
 */
const TRACK = ['PENDING_PAYMENT', 'PAYMENT_REVIEW', 'PAID', 'PREPARING', 'SHIPPED', 'DELIVERED']

export function OrderTimeline({ status, byTransfer }: { status: string; byTransfer: boolean }) {
  if (status === 'CANCELLED' || status === 'REFUNDED') {
    return (
      <p className="mt-6 rounded-2xl border border-danger px-4 py-3 text-sm text-danger">
        این سفارش {statusLabelFa(status)}.
      </p>
    )
  }

  const track = byTransfer ? TRACK : TRACK.filter((step) => step !== 'PAYMENT_REVIEW')
  const current = track.indexOf(status)

  return (
    <ol className="mt-8 flex flex-wrap gap-x-2 gap-y-3" aria-label="مراحل سفارش">
      {track.map((step, index) => {
        const done = index <= current
        return (
          <li key={step} className="flex items-center gap-2">
            <span aria-hidden className={cn('size-2 rotate-45', done ? 'bg-brand' : 'bg-line')} />
            <span className={cn('text-2xs', done ? 'text-strong' : 'text-soft')}>
              {statusLabelFa(step)}
            </span>
            {index < track.length - 1 && <span aria-hidden className="ms-1 h-px w-5 bg-line" />}
          </li>
        )
      })}
    </ol>
  )
}
