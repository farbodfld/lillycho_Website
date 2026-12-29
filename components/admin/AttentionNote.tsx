'use client'

import { useActionState } from 'react'
import { clearAttentionAction, type AdminActionState } from '@/app/actions/admin-orders'
import { Button } from '@/components/ui/Button'

/** Something only a person can sort out, such as money for a cancelled order. */
export function AttentionNote({ orderId, note }: { orderId: string; note: string }) {
  const [state, formAction, pending] = useActionState<AdminActionState, FormData>(
    clearAttentionAction,
    {},
  )

  return (
    <section aria-labelledby="attention-heading" className="mt-6 rounded-2xl border border-danger p-5">
      <h3 id="attention-heading" className="font-display text-lg text-danger">
        نیاز به پیگیری
      </h3>
      <p className="mt-2 text-sm leading-loose text-strong">{note}</p>
      <form action={formAction} className="mt-4">
        <input type="hidden" name="orderId" value={orderId} />
        {state.error && (
          <p role="alert" className="mb-3 text-2xs text-danger">
            {state.error}
          </p>
        )}
        <Button type="submit" variant="secondary" loading={pending}>
          رسیدگی شد
        </Button>
      </form>
    </section>
  )
}
