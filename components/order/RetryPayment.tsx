'use client'

import { useActionState } from 'react'
import { retryPaymentAction, type FormState } from '@/app/actions/checkout'
import { Button } from '@/components/ui/Button'

/** Opens the bank's page again for an order that is saved but not paid. */
export function RetryPayment({ orderNumber, accessKey }: { orderNumber: string; accessKey: string }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(retryPaymentAction, null)

  return (
    <form action={formAction} className="mt-5">
      <input type="hidden" name="orderNumber" value={orderNumber} />
      <input type="hidden" name="key" value={accessKey} />
      {state && (
        <p role="alert" className="mb-4 text-sm leading-loose text-danger">
          {state.message}
        </p>
      )}
      <Button type="submit" size="lg" loading={pending}>
        تلاش دوباره
      </Button>
    </form>
  )
}
