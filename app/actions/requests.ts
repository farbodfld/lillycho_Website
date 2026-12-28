'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/lib/db'
import { audit } from '@/lib/audit'
import { requireAdmin } from '@/lib/auth/dal'
import { currentShopper } from '@/lib/cart'
import { guarded } from '@/lib/guarded'
import { allow } from '@/lib/rate-limit'
import { fail, ok, TOO_MANY, type Result } from '@/lib/result'
import { createCustomOrderRequest } from '@/lib/shop/custom-orders'
import { invalid, mobile, toLatinDigits } from '@/lib/validation'

/**
 * The two things customers ask for that are not an order yet: a bespoke quote,
 * and being told when a sold-out flavour returns.
 */

/**
 * A bespoke order request.
 *
 * It lands in the admin inbox rather than only in a WhatsApp message, so
 * nothing is lost when the brand is busy — but the customer still gets the
 * pre-written message to send, because that is how they are used to talking to
 * this brand.
 */
export async function submitCustomOrderAction(
  input: unknown,
): Promise<Result<{ reference: string }>> {
  return guarded('custom order', async () => {
    const result = await createCustomOrderRequest(await currentShopper(), input)
    if (result.ok) revalidatePath('/admin/custom-orders')
    return result
  })
}

const CONTACT = 'یه ایمیل یا شماره موبایل درست بنویس.'
const StockAlertInput = z.object({
  variantId: z.string().min(1).max(100),
  contact: z.union([z.email().max(120).transform((v) => v.toLowerCase()), mobile], CONTACT),
})

/** «خبرم کن» — remember who to tell when this variant is back. */
export async function createStockAlertAction(input: unknown): Promise<Result> {
  return guarded('stock alert', async () => {
    const parsed = StockAlertInput.safeParse(input)
    if (!parsed.success) return invalid(parsed.error, CONTACT)
    const { variantId, contact } = parsed.data

    const { userId, ip } = await currentShopper()
    if (!(await allow({ 'stock-alert.contact': contact, 'stock-alert.ip': ip }))) return fail(TOO_MANY)

    const variant = await db.productVariant.findUnique({ where: { id: variantId } })
    if (!variant) return fail('این محصول پیدا نشد.')
    if (variant.stock > 0) return fail('این محصول همین الان موجوده! صفحه رو تازه کن.')

    // Asking twice is not an error; it is the same request.
    await db.stockAlert.upsert({
      where: { variantId_contact: { variantId, contact } },
      update: { notifiedAt: null, userId },
      create: { variantId, contact, userId },
    })
    return ok(null)
  })
}

export interface RequestState {
  error?: string
  ok?: string
}

const QuoteInput = z.object({
  requestId: z.string().min(1),
  status: z.enum(['NEW', 'QUOTED', 'ACCEPTED', 'REJECTED', 'CONVERTED']),
  quoteToman: z.string().optional(),
  adminNote: z.string().trim().max(1000).optional(),
})

export async function updateCustomOrderAction(
  _prev: RequestState,
  formData: FormData,
): Promise<RequestState> {
  const admin = await requireAdmin()

  const parsed = QuoteInput.safeParse(Object.fromEntries(formData))
  if (!parsed.success) return { error: 'ورودی نامعتبره.' }

  const { requestId, status, quoteToman, adminNote } = parsed.data
  const quote = quoteToman?.trim() ? Number(toLatinDigits(quoteToman).replace(/[,٬\s]/g, '')) : null

  if (quote !== null && !(Number.isInteger(quote) && quote >= 0 && quote <= 1_000_000_000)) {
    return { error: 'مبلغ پیشنهادی باید عدد باشه.' }
  }

  await db.customOrderRequest.update({
    where: { id: requestId },
    data: { status, quoteToman: quote, adminNote: adminNote || null },
  })
  await audit(admin, 'custom-order.update', requestId, { status, quoteToman: quote })

  revalidatePath('/admin/custom-orders')
  return { ok: 'ذخیره شد.' }
}
