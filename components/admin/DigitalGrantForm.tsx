'use client'

import { useActionState } from 'react'
import { grantDigitalAccessAction, type AdminActionState } from '@/app/actions/admin-orders'
import { Button } from '@/components/ui/Button'

/**
 * Handing over a digital purchase.
 *
 * The course is sold here but not delivered here: after payment the admin
 * records the access link and the buyer finds it in their profile. That is a
 * deliberate simplification — hosting video was not worth building before
 * anybody had bought the course.
 */
export function DigitalGrantForm({
  orderId,
  products,
}: {
  orderId: string
  products: { id: string; nameFa: string }[]
}) {
  const [state, formAction, pending] = useActionState<AdminActionState, FormData>(
    grantDigitalAccessAction,
    {},
  )

  return (
    <section aria-labelledby="grant-heading" className="rounded-2xl border border-edge p-5">
      <h3 id="grant-heading" className="font-display text-lg text-strong">
        ثبت دسترسی محصول دیجیتال
      </h3>

      <form action={formAction} className="mt-4 space-y-4">
        <input type="hidden" name="orderId" value={orderId} />

        <div>
          <label htmlFor="productId" className="block text-sm text-body">
            محصول
          </label>
          <select
            id="productId"
            name="productId"
            className="mt-2 min-h-12 w-full border border-edge bg-surface px-3 text-base text-strong"
          >
            {products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.nameFa}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="accessUrl" className="block text-sm text-body">
            لینک دسترسی
          </label>
          <input
            id="accessUrl"
            name="accessUrl"
            required
            dir="ltr"
            placeholder="https://..."
            className="mt-2 min-h-12 w-full border border-edge bg-surface px-4 py-3 text-base text-strong"
          />
        </div>

        <div>
          <label htmlFor="note" className="block text-sm text-body">
            توضیح برای مشتری
          </label>
          <input
            id="note"
            name="note"
            className="mt-2 min-h-12 w-full border border-edge bg-surface px-4 py-3 text-base text-strong"
            placeholder="اختیاری"
          />
        </div>

        {state.error && (
          <p role="alert" className="text-2xs text-danger">
            {state.error}
          </p>
        )}
        {state.ok && <p className="text-2xs text-ok">{state.ok}</p>}

        <Button type="submit" loading={pending}>
          ثبت دسترسی
        </Button>
      </form>
    </section>
  )
}
