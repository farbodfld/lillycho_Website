'use client'

import { useActionState, useState } from 'react'
import { reviewPaymentAction, type AdminActionState } from '@/app/actions/admin-orders'
import { formatToman } from '@/lib/format'
import { Button } from '@/components/ui/Button'

/**
 * Reviewing a bank transfer.
 *
 * The receipt opens full size in a new tab — judging a phone photo of a bank
 * slip inside a thumbnail is how wrong approvals happen. Rejecting demands a
 * reason, because the customer is shown it and otherwise has no idea what to
 * fix before trying again.
 */
export function PaymentReview({
  paymentId,
  status,
  receiptUrl,
  receiptNote,
  rejectionReason,
  amountToman,
  reviewerName,
}: {
  paymentId: string
  status: string
  receiptUrl: string | null
  receiptNote: string | null
  rejectionReason: string | null
  amountToman: number
  reviewerName: string | null
}) {
  const [state, formAction, pending] = useActionState<AdminActionState, FormData>(
    reviewPaymentAction,
    {},
  )
  const [decision, setDecision] = useState<'approve' | 'reject'>('approve')

  const settled = status === 'APPROVED' || status === 'REJECTED'

  return (
    <section aria-labelledby="payment-heading" className="border border-lilac/25 p-5">
      <h3 id="payment-heading" className="font-display text-lg text-cream">
        رسید پرداخت
      </h3>
      <p className="mt-2 text-sm text-gold">{formatToman(amountToman)}</p>

      {receiptUrl ? (
        <a
          href={receiptUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex min-h-11 items-center text-sm text-gold underline underline-offset-4"
        >
          دیدن فایل رسید
        </a>
      ) : (
        <p className="mt-4 text-sm text-mauve">مشتری هنوز رسیدی آپلود نکرده.</p>
      )}

      {receiptNote && <p className="mt-2 text-2xs text-lilac">توضیح مشتری: {receiptNote}</p>}

      {settled ? (
        <p className="mt-5 text-sm text-mauve">
          {status === 'APPROVED' ? 'تأیید شده' : `رد شده — ${rejectionReason ?? ''}`}
          {reviewerName ? ` (${reviewerName})` : ''}
        </p>
      ) : (
        receiptUrl && (
          <form action={formAction} className="mt-5">
            <input type="hidden" name="paymentId" value={paymentId} />
            <input type="hidden" name="decision" value={decision} />

            {decision === 'reject' && (
              <div className="mb-4">
                <label htmlFor="reason" className="block text-sm text-mauve">
                  دلیل رد کردن
                </label>
                <input
                  id="reason"
                  name="reason"
                  required
                  className="mt-2 min-h-12 w-full border border-lilac/30 bg-transparent px-4 py-3 text-base text-cream"
                  placeholder="مثلاً مبلغ با سفارش نمی‌خونه"
                />
              </div>
            )}

            {state.error && (
              <p role="alert" className="mb-3 text-2xs text-ruby">
                {state.error}
              </p>
            )}
            {state.ok && <p className="mb-3 text-2xs text-leaf">{state.ok}</p>}

            <div className="flex flex-wrap gap-3">
              <Button
                type="submit"
                loading={pending && decision === 'approve'}
                onClick={() => setDecision('approve')}
              >
                تأیید پرداخت
              </Button>
              <Button
                type={decision === 'reject' ? 'submit' : 'button'}
                variant="secondary"
                loading={pending && decision === 'reject'}
                onClick={() => setDecision('reject')}
              >
                رد کردن
              </Button>
            </div>
          </form>
        )
      )}
    </section>
  )
}
