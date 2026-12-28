'use client'

import { useActionState } from 'react'
import { uploadReceiptAction, type CheckoutState } from '@/app/actions/checkout'
import { Button } from '@/components/ui/Button'

/**
 * Uploading proof of a bank transfer.
 *
 * This is the step that stands in for a payment gateway: the customer pays
 * card-to-card and shows the receipt, and an admin approves it. The file goes
 * to storage through a Server Action, so no upload credentials ever reach the
 * browser.
 */
export function ReceiptUpload({ orderNumber }: { orderNumber: string }) {
  const [state, formAction, pending] = useActionState<CheckoutState, FormData>(
    uploadReceiptAction,
    {},
  )

  return (
    <form action={formAction} className="mt-6">
      <input type="hidden" name="orderNumber" value={orderNumber} />

      <label htmlFor="receipt" className="block text-sm text-mauve">
        تصویر رسید پرداخت
      </label>
      <input
        id="receipt"
        name="receipt"
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif,application/pdf"
        required
        className="mt-2 block min-h-12 w-full border border-lilac/30 px-4 py-3 text-sm text-mauve file:me-4 file:min-h-9 file:border-0 file:bg-lilac/15 file:px-4 file:text-sm file:text-cream"
      />
      <p className="mt-1.5 text-2xs text-lilac">عکس یا PDF، حداکثر ۵ مگابایت.</p>

      <label htmlFor="receiptNote" className="mt-5 block text-sm text-mauve">
        توضیح
      </label>
      <input
        id="receiptNote"
        name="receiptNote"
        className="mt-2 min-h-12 w-full border border-lilac/30 bg-transparent px-4 py-3 text-base text-cream"
        placeholder="اختیاری — مثلاً چهار رقم آخر کارت"
      />

      {state.error && (
        <p role="alert" className="mt-3 text-2xs text-ruby">
          {state.error}
        </p>
      )}

      <Button type="submit" size="lg" loading={pending} className="mt-5">
        ارسال رسید
      </Button>
    </form>
  )
}
