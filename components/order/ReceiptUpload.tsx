'use client'

import { useActionState, useState } from 'react'
import { uploadReceiptAction, type FormState } from '@/app/actions/checkout'
import { Button } from '@/components/ui/Button'

/**
 * Uploading proof of a bank transfer.
 *
 * This is the step that stands in for a payment gateway: the customer pays
 * card-to-card and shows the receipt, and an admin approves it. The file goes
 * to storage through a Server Action, so no upload credentials ever reach the
 * browser.
 */
const MAX_BYTES = 4 * 1024 * 1024

export function ReceiptUpload({ orderNumber, accessKey }: { orderNumber: string; accessKey: string }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(uploadReceiptAction, null)
  // The host cuts off anything larger before our code sees it, so a file that
  // is too big has to be caught here to get an answer at all.
  const [tooBig, setTooBig] = useState(false)
  const error = tooBig ? 'حجم فایل نباید از ۴ مگابایت بیشتر باشه.' : state?.message

  return (
    <form action={formAction} className="mt-6">
      <input type="hidden" name="orderNumber" value={orderNumber} />
      <input type="hidden" name="key" value={accessKey} />

      <label htmlFor="receipt" className="block text-sm text-body">
        تصویر رسید پرداخت
      </label>
      <input
        id="receipt"
        name="receipt"
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif,application/pdf"
        required
        onChange={(event) => setTooBig((event.target.files?.[0]?.size ?? 0) > MAX_BYTES)}
        className="mt-2 block min-h-12 w-full border border-edge px-4 py-3 text-sm text-body file:me-4 file:min-h-9 file:rounded-full file:border-0 file:bg-line file:px-4 file:text-sm file:text-strong"
      />
      <p className="mt-1.5 text-2xs text-soft">عکس یا PDF، حداکثر ۴ مگابایت.</p>

      <label htmlFor="receiptNote" className="mt-5 block text-sm text-body">
        توضیح
      </label>
      <input
        id="receiptNote"
        name="receiptNote"
        className="mt-2 min-h-12 w-full border border-edge bg-surface px-4 py-3 text-base text-strong"
        placeholder="اختیاری — مثلاً چهار رقم آخر کارت"
      />

      {error && (
        <p role="alert" className="mt-3 text-2xs text-danger">
          {error}
        </p>
      )}

      <Button type="submit" size="lg" loading={pending} disabled={tooBig} className="mt-5">
        ارسال رسید
      </Button>
    </form>
  )
}
