'use client'

import { useActionState, useState } from 'react'
import { setOrderStatusAction, type AdminActionState } from '@/app/actions/admin-orders'
import { statusLabelFa } from '@/lib/order-status'
import { Button } from '@/components/ui/Button'

/**
 * Moving an order along.
 *
 * Only transitions the server will actually accept are offered, so the panel
 * never suggests something that is then refused. Marking an order shipped asks
 * for the tracking code in the same step — an order marked shipped with no code
 * is one the customer cannot chase.
 */
export function StatusControl({
  orderId,
  current,
  next,
  trackingCode,
}: {
  orderId: string
  current: string
  next: string[]
  trackingCode: string | null
}) {
  const [state, formAction, pending] = useActionState<AdminActionState, FormData>(
    setOrderStatusAction,
    {},
  )
  const [status, setStatus] = useState(next[0] ?? '')

  if (next.length === 0) {
    return (
      <section aria-labelledby="status-heading">
        <h3 id="status-heading" className="font-display text-lg text-cream">
          وضعیت
        </h3>
        <p className="mt-3 text-sm text-mauve">
          این سفارش در وضعیت نهایی «{statusLabelFa(current)}» است.
        </p>
      </section>
    )
  }

  return (
    <section aria-labelledby="status-heading">
      <h3 id="status-heading" className="font-display text-lg text-cream">
        تغییر وضعیت
      </h3>

      <form action={formAction} className="mt-4">
        <input type="hidden" name="orderId" value={orderId} />

        <label htmlFor="status" className="block text-sm text-mauve">
          وضعیت بعدی
        </label>
        <select
          id="status"
          name="status"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          className="mt-2 min-h-12 w-full border border-lilac/30 bg-plum px-3 text-base text-cream"
        >
          {next.map((option) => (
            <option key={option} value={option}>
              {statusLabelFa(option)}
            </option>
          ))}
        </select>

        {status === 'SHIPPED' && (
          <div className="mt-4">
            <label htmlFor="trackingCode" className="block text-sm text-mauve">
              کد رهگیری
            </label>
            <input
              id="trackingCode"
              name="trackingCode"
              defaultValue={trackingCode ?? ''}
              required
              dir="ltr"
              className="mt-2 min-h-12 w-full border border-lilac/30 bg-transparent px-4 py-3 text-base text-cream"
            />
          </div>
        )}

        {state.error && (
          <p role="alert" className="mt-3 text-2xs text-ruby">
            {state.error}
          </p>
        )}
        {state.ok && <p className="mt-3 text-2xs text-leaf">{state.ok}</p>}

        <Button type="submit" loading={pending} className="mt-4 w-full">
          ثبت وضعیت
        </Button>
      </form>
    </section>
  )
}
