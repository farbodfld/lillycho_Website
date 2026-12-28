'use server'

import { redirect } from 'next/navigation'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getCart, getOrCreateCart } from '@/lib/cart'
import { getSession } from '@/lib/auth/dal'
import { CheckoutError, createOrder, quoteCart } from '@/lib/orders'
import { getPaymentDriver } from '@/lib/payment'
import { uploadFile, UploadError } from '@/lib/storage'
import { notifyOrderPlaced } from '@/lib/notify'

/**
 * Checkout.
 *
 * Reachable by direct POST like any Server Action, so it re-reads the session,
 * re-reads the cart from the database and lets `createOrder` re-price
 * everything. The only things taken from the request are the buyer's own
 * details and which options they picked.
 */

/** Iranian mobile numbers, accepting Persian digits. */
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹'
const toLatinDigits = (value: string) =>
  value.replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))

const phone = z
  .string()
  .transform(toLatinDigits)
  .refine((v) => /^09\d{9}$/.test(v.trim()), 'شماره موبایل باید با ۰۹ شروع بشه و ۱۱ رقم باشه.')

const CheckoutSchema = z.object({
  customerName: z.string().trim().min(2, 'اسمت رو بنویس.'),
  customerPhone: phone,
  customerEmail: z.string().trim().email().optional().or(z.literal('')),
  shippingMethodId: z.string().optional(),
  province: z.string().trim().optional(),
  city: z.string().trim().optional(),
  line1: z.string().trim().optional(),
  postalCode: z.string().trim().optional(),
  couponCode: z.string().trim().optional(),
  noteFa: z.string().trim().max(500).optional(),
})

export interface CheckoutState {
  error?: string
  fieldErrors?: Record<string, string>
}

export async function placeOrderAction(
  _prev: CheckoutState,
  formData: FormData,
): Promise<CheckoutState> {
  const parsed = CheckoutSchema.safeParse(Object.fromEntries(formData))
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? 'form')
      fieldErrors[key] ??= issue.message
    }
    return { fieldErrors }
  }

  const input = parsed.data
  const session = await getSession()
  const cart = await getCart()
  if (cart.lines.length === 0) return { error: 'سبد خریدت خالیه.' }

  const cartId = await getOrCreateCart()
  const quote = await quoteCart(cartId, input.couponCode, input.shippingMethodId)

  // A physical order needs somewhere to go.
  if (!quote.allDigital) {
    const missing: Record<string, string> = {}
    if (!input.province) missing.province = 'استان رو بنویس.'
    if (!input.city) missing.city = 'شهر رو بنویس.'
    if (!input.line1) missing.line1 = 'آدرس رو کامل بنویس.'
    if (!input.shippingMethodId) missing.shippingMethodId = 'روش ارسال رو انتخاب کن.'
    if (Object.keys(missing).length) return { fieldErrors: missing }
  }

  let orderNumber: string

  try {
    const order = await createOrder({
      cartId,
      userId: session?.user?.id,
      customerName: input.customerName,
      customerPhone: toLatinDigits(input.customerPhone).trim(),
      customerEmail: input.customerEmail || session?.user?.email,
      shippingMethodId: quote.allDigital ? undefined : input.shippingMethodId,
      address: quote.allDigital
        ? undefined
        : {
            fullName: input.customerName,
            phone: toLatinDigits(input.customerPhone).trim(),
            province: input.province ?? '',
            city: input.city ?? '',
            line1: input.line1 ?? '',
            ...(input.postalCode ? { postalCode: input.postalCode } : {}),
          },
      couponCode: input.couponCode || undefined,
      noteFa: input.noteFa || undefined,
    })

    orderNumber = order.orderNumber

    if (session && !quote.allDigital) await rememberAddress(session.user.id, input)

    // Open a payment in whichever mode is live.
    const driver = await getPaymentDriver()
    const started = await driver.start({
      orderId: order.id,
      orderNumber: order.orderNumber,
      amountToman: order.totalToman,
    })

    await db.payment.create({
      data: {
        orderId: order.id,
        provider: driver.provider,
        status: started.status,
        amountToman: order.totalToman,
        authority: started.authority ?? null,
      },
    })

    if (driver.isManual) {
      await db.order.update({ where: { id: order.id }, data: { status: 'PENDING_PAYMENT' } })
    }

    await notifyOrderPlaced(order.id)

    // A gateway owns the next step; card-to-card stays on our pages.
    if (started.redirectUrl) redirect(started.redirectUrl)
  } catch (cause) {
    if (cause instanceof CheckoutError) return { error: cause.message }
    // `redirect` throws by design; it must not be swallowed here.
    if (cause instanceof Error && cause.message === 'NEXT_REDIRECT') throw cause
    if (typeof cause === 'object' && cause !== null && 'digest' in cause) throw cause
    console.error('[checkout]', cause)
    return { error: 'ثبت سفارش انجام نشد. یک بار دیگه امتحان کن.' }
  }

  redirect(`/order/${orderNumber}`)
}

/**
 * Keeps the address in the buyer's address book, so their next order fills
 * itself in. Best effort: an order that went through is never failed by this.
 */
async function rememberAddress(userId: string, input: z.infer<typeof CheckoutSchema>) {
  try {
    const fields = {
      fullName: input.customerName,
      phone: toLatinDigits(input.customerPhone).trim(),
      province: input.province ?? '',
      city: input.city ?? '',
      line1: input.line1 ?? '',
      postalCode: input.postalCode || null,
    }
    const existing = await db.address.findFirst({
      where: { userId, province: fields.province, city: fields.city, line1: fields.line1 },
    })
    if (existing) {
      await db.address.update({ where: { id: existing.id }, data: fields })
      return
    }
    const count = await db.address.count({ where: { userId } })
    await db.address.create({ data: { ...fields, userId, isDefault: count === 0 } })

    // The first phone number they give us completes their profile.
    await db.user.updateMany({ where: { id: userId, phone: null }, data: { phone: fields.phone } })
  } catch (cause) {
    console.error('[checkout] could not save address', cause)
  }
}

/** Attaches a bank transfer receipt and sends the order for review. */
export async function uploadReceiptAction(
  _prev: CheckoutState,
  formData: FormData,
): Promise<CheckoutState> {
  const orderNumber = String(formData.get('orderNumber') ?? '')
  const note = String(formData.get('receiptNote') ?? '').trim()
  const file = formData.get('receipt')

  if (!(file instanceof File)) return { error: 'فایل رسید رو انتخاب کن.' }

  const order = await db.order.findUnique({
    where: { orderNumber },
    include: { payments: { orderBy: { createdAt: 'desc' }, take: 1 } },
  })
  if (!order) return { error: 'این سفارش پیدا نشد.' }
  if (order.status !== 'PENDING_PAYMENT' && order.status !== 'PAYMENT_REVIEW') {
    return { error: 'برای این سفارش نیازی به رسید نیست.' }
  }

  try {
    const url = await uploadFile(file, 'receipts')
    const payment = order.payments[0]

    if (payment) {
      await db.payment.update({
        where: { id: payment.id },
        data: { receiptUrl: url, receiptNote: note || null, status: 'AWAITING_REVIEW' },
      })
    } else {
      await db.payment.create({
        data: {
          orderId: order.id,
          provider: 'CARD_TO_CARD',
          status: 'AWAITING_REVIEW',
          amountToman: order.totalToman,
          receiptUrl: url,
          receiptNote: note || null,
        },
      })
    }

    await db.order.update({ where: { id: order.id }, data: { status: 'PAYMENT_REVIEW' } })
  } catch (cause) {
    if (cause instanceof UploadError) return { error: cause.message }
    console.error('[receipt]', cause)
    return { error: 'آپلود رسید انجام نشد.' }
  }

  redirect(`/order/${orderNumber}`)
}

/** Live totals for the checkout summary as the buyer changes their choices. */
export async function quoteAction(input: {
  couponCode?: string
  shippingMethodId?: string
}) {
  const cartId = await getOrCreateCart()
  return quoteCart(cartId, input.couponCode, input.shippingMethodId)
}
