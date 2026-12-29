'use client'

import { useActionState, useState } from 'react'
import { reviewPaymentAction, type AdminActionState } from '@/app/actions/admin-orders'
import { Outcome } from '@/components/admin/parts'
import { CONTROL, LABEL, TEXT_LINK } from '@/components/admin/styles'
import { formatToman } from '@/lib/format'
import { Button } from '@/components/ui/Button'

/**
 * Reviewing a bank transfer.
 *
 * The receipt is shown as wide as the page and opens full size in a new tab:
 * judging a phone photo of a bank slip inside a thumbnail is how wrong approvals
 * happen. Rejecting demands a reason, because the customer is shown it and
 * otherwise has no idea what to fix before trying again.
 */
export function PaymentReview({
  paymentId,
  status,
  receipt,
  receiptNote,
  rejectionReason,
  amountToman,
  reviewerName,
  earlier,
}: {
  paymentId: string
  status: string
  receipt: { href: string; isPicture: boolean } | null
  receiptNote: string | null
  rejectionReason: string | null
  amountToman: number
  reviewerName: string | null
  /** Receipts of the same order that were refused before this one. */
  earlier: { id: string; href: string | null; reason: string | null }[]
}) {
  const [state, act, pending] = useActionState<AdminActionState, FormData>(reviewPaymentAction, {})
  const [rejecting, setRejecting] = useState(false)
  const settled = status === 'APPROVED' || status === 'REJECTED'

  return (
    <section aria-labelledby="payment-heading" className="rounded-2xl border border-line bg-surface p-4">
      <h3 id="payment-heading" className="font-display text-lg text-strong">
        رسید پرداخت
      </h3>
      <p className="mt-1 text-sm text-body">
        باید <span className="text-base font-bold text-strong">{formatToman(amountToman)}</span> باشه.
      </p>

      {receipt ? (
        <a href={receipt.href} target="_blank" rel="noopener noreferrer" className={receipt.isPicture ? 'mt-3 block' : TEXT_LINK}>
          {receipt.isPicture && (
            // eslint-disable-next-line @next/next/no-img-element -- private: only this route may read it, not the image optimiser
            <img src={receipt.href} alt="عکس رسید" className="max-h-[70svh] w-full rounded-xl border border-line bg-page object-contain" />
          )}
          <span className={receipt.isPicture ? TEXT_LINK : undefined}>{receipt.isPicture ? 'دیدن در اندازه‌ی کامل' : 'دیدن فایل رسید'}</span>
        </a>
      ) : (
        <p className="mt-3 text-sm text-body">مشتری هنوز رسیدی آپلود نکرده.</p>
      )}
      {receiptNote && <p className="mt-2 text-sm text-body">توضیح مشتری: {receiptNote}</p>}

      {settled && (
        <p className={`mt-3 text-sm font-bold ${status === 'APPROVED' ? 'text-ok' : 'text-danger'}`}>
          {status === 'APPROVED' ? 'تأیید شده' : `رد شده: ${rejectionReason ?? ''}`}
          {reviewerName ? ` (${reviewerName})` : ''}
        </p>
      )}

      {!settled && receipt && (
        <form action={act} className="mt-3">
          <input type="hidden" name="paymentId" value={paymentId} />
          <input type="hidden" name="decision" value={rejecting ? 'reject' : 'approve'} />
          {rejecting ? (
            <>
              <label htmlFor="reason" className={LABEL}>
                دلیل رد کردن
              </label>
              <input id="reason" name="reason" required maxLength={300} autoFocus placeholder="مثلاً مبلغ با سفارش نمی‌خونه" className={CONTROL} />
              <p className="mt-1 text-2xs text-soft">مشتری همین متن رو می‌بینه و می‌تونه رسید تازه بفرسته.</p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <Button key="reject" type="submit" loading={pending}>
                  رد کن
                </Button>
                <Button key="back" type="button" variant="ghost" onClick={() => setRejecting(false)}>
                  برگشت
                </Button>
              </div>
            </>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <Button key="approve" type="submit" loading={pending}>
                تأیید پرداخت
              </Button>
              <Button key="ask" type="button" variant="secondary" onClick={() => setRejecting(true)}>
                رد کردن
              </Button>
            </div>
          )}
          <div className="mt-3 empty:hidden">
            <Outcome state={state} />
          </div>
        </form>
      )}

      {earlier.length > 0 && (
        <div className="mt-4 border-t border-line pt-3 text-sm">
          <h4 className="font-semibold text-strong">رسیدهای قبلی که رد شدن</h4>
          <ul>
            {earlier.map((payment) => (
              <li key={payment.id} className="flex flex-wrap items-center gap-x-4 text-body">
                {payment.reason ?? 'بدون دلیل'}
                {payment.href && (
                  <a href={payment.href} target="_blank" rel="noopener noreferrer" className={TEXT_LINK}>
                    دیدن
                  </a>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
