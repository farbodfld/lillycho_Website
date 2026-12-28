'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { getSession } from '@/lib/auth/dal'
import { currentShopper } from '@/lib/cart'
import { guarded } from '@/lib/guarded'
import { orderPath } from '@/lib/order-access'
import { fail, type Failure, type Result } from '@/lib/result'
import { revalidateStorefront } from '@/lib/revalidate'
import { placeOrder, quoteOrder, retryPayment, submitReceipt, type Quote } from '@/lib/shop/orders'
import { textField } from '@/lib/validation'

/**
 * Checkout, as the browser reaches it. The rules are in lib/shop/orders.ts;
 * here a form becomes plain input and an answer becomes a redirect.
 */

/** A form's state: nothing yet, or why it was refused. Success redirects. */
export type FormState = Failure | null

export async function placeOrderAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return guarded('checkout', async () => {
    const [shopper, session] = await Promise.all([currentShopper(), getSession()])
    const placed = await placeOrder(shopper, session?.user ?? null, Object.fromEntries(formData))
    if (!placed.ok) return placed

    const { touchedSlugs, gatewayUrl, gatewayFailed, ...order } = placed.data
    await revalidateStorefront(touchedSlugs)
    redirect(gatewayUrl ?? orderPath(order, gatewayFailed ? 'not-started' : undefined))
  })
}

const orderRef = (formData: FormData) => ({
  orderNumber: textField(formData, 'orderNumber'),
  key: textField(formData, 'key'),
})

/** «تلاش دوباره» on the order page. */
export async function retryPaymentAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return guarded('payment retry', async () => {
    const retried = await retryPayment(await currentShopper(), orderRef(formData))
    if (!retried.ok) return retried
    redirect(retried.data.gatewayUrl)
  })
}

export async function uploadReceiptAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return guarded('receipt', async () => {
    const file = formData.get('receipt')
    if (!(file instanceof File) || file.size === 0) return fail('فایل رسید رو انتخاب کن.')

    const ref = orderRef(formData)
    const sent = await submitReceipt(
      await currentShopper(),
      ref,
      file,
      textField(formData, 'receiptNote'),
    )
    if (!sent.ok) return sent

    revalidatePath('/admin/orders')
    // Back to the page they are on, with the same key if that is how they came.
    redirect(ref.key ? orderPath({ orderNumber: ref.orderNumber, accessToken: ref.key }) : `/order/${ref.orderNumber}`)
  })
}

/** Live totals for the checkout summary as the buyer changes their choices. */
export async function quoteAction(input: unknown): Promise<Result<Quote>> {
  return guarded('quote', async () => quoteOrder(await currentShopper(), input))
}
