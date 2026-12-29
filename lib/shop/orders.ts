import 'server-only'
import { after } from 'next/server'
import { z } from 'zod'
import type { OrderStatus } from '@prisma/client'
import { realEmail } from '@/lib/account-email'
import { db } from '@/lib/db'
import { logError } from '@/lib/log'
import { notifyOrderPlaced, notifyReceipt } from '@/lib/notify'
import { mayOpenOrder } from '@/lib/order-access'
import {
  AWAITING_PAYMENT,
  GATEWAY_HOLD,
  inFuture,
  moveOrder,
} from '@/lib/order-state'
import { releaseExpiredOrders } from '@/lib/expiry'
import { CheckoutError, createOrder, quoteCart, SignInRequiredError, StockError } from '@/lib/orders'
import { activeProvider, isGateway } from '@/lib/payment'
import { waysToPay } from '@/lib/payment/methods'
import { openGateway, settleOpenPayments } from '@/lib/payments'
import { allow, isOver } from '@/lib/rate-limit'
import { fail, ok, TOO_MANY, type Result } from '@/lib/result'
import { fitCartToStock, GIFT_NOTE_MAX, readCart } from '@/lib/shop/cart'
import type { Shopper } from '@/lib/shop/shopper'
import { isProvince } from '@/data/iran'
import { invalidFields, mobile } from '@/lib/validation'
import { storeReceipt, UploadError } from '@/lib/storage'

/** Said for an order that does not exist and for one that is not yours alike. */
const NO_SUCH_ORDER = 'این سفارش پیدا نشد.'

/** What opens an order: being signed in as its owner, or the key in its link. */
export interface OrderRef {
  orderNumber: string
  key?: string | null
}

async function findOwn(shopper: Shopper, ref: OrderRef) {
  const order = await db.order.findUnique({
    where: { orderNumber: ref.orderNumber },
    include: { items: true, payments: { orderBy: { createdAt: 'desc' } } },
  })
  if (!order || !mayOpenOrder(order, { userId: shopper.userId, key: ref.key })) return null
  return order
}

export interface OrderStatusView {
  orderNumber: string
  status: OrderStatus
  totalToman: number
  trackingCode: string | null
  /** When an unpaid order will be cancelled by itself. */
  expiresAt: Date | null
  items: { nameFa: string; quantity: number }[]
}

export async function readOrderStatus(
  shopper: Shopper,
  ref: OrderRef,
): Promise<Result<OrderStatusView>> {
  const order = await findOwn(shopper, ref)
  if (!order) return fail(NO_SUCH_ORDER)
  return ok({
    orderNumber: order.orderNumber,
    status: order.status,
    totalToman: order.totalToman,
    trackingCode: order.trackingCode,
    expiresAt: order.status === 'PENDING_PAYMENT' ? order.expiresAt : null,
    items: order.items.map((item) => ({ nameFa: item.productNameFa, quantity: item.quantity })),
  })
}

// ─── Prices before ordering ─────────────────────────────────────────────────

const QuoteInput = z.object({
  couponCode: z.string().trim().max(40).optional(),
  shippingMethodId: z.string().max(100).optional(),
  gift: z.boolean().optional(),
})
export type Quote = Awaited<ReturnType<typeof quoteCart>>

/** Guessing codes is limited; re-pricing with a valid one is not. */
async function guardedQuote(
  shopper: Shopper,
  cartId: string,
  input: z.infer<typeof QuoteInput>,
): Promise<Result<Quote>> {
  const guesses = { 'coupon.cart': cartId, 'coupon.ip': shopper.ip }
  const couponCode = input.couponCode || undefined
  if (couponCode && (await isOver(guesses))) {
    return fail('کد تخفیف رو چند بار اشتباه زدی. یک ساعت دیگه دوباره امتحان کن.')
  }
  const quote = await quoteCart(cartId, { ...input, couponCode })
  if (quote.couponError) await allow(guesses)
  return ok(quote)
}

export async function quoteOrder(shopper: Shopper, input: unknown): Promise<Result<Quote>> {
  const parsed = QuoteInput.safeParse(input)
  if (!parsed.success) return invalidFields(parsed.error)
  const cart = await readCart(shopper)
  if (!cart.id) return fail('سبد خریدت خالیه.')
  return guardedQuote(shopper, cart.id, parsed.data)
}

// ─── Placing an order ───────────────────────────────────────────────────────

const optionalText = (max: number) => z.string().trim().max(max).optional()

const CheckoutInput = z.object({
  customerName: z.string('اسمت رو بنویس.').trim().min(2, 'اسمت رو بنویس.').max(80),
  customerPhone: mobile,
  customerEmail: z.email('ایمیل درست نیست.').max(200).optional().or(z.literal('')),
  shippingMethodId: optionalText(100),
  province: optionalText(40),
  city: optionalText(60),
  line1: optionalText(400),
  postalCode: optionalText(20),
  couponCode: optionalText(40),
  noteFa: optionalText(500),
  /** Ticked: the order is a gift, and the note below goes on its card. */
  gift: z.literal('on').optional(),
  giftNoteFa: optionalText(GIFT_NOTE_MAX),
  payBy: z.enum(['online', 'card']).optional(),
})
type CheckoutDetails = z.infer<typeof CheckoutInput>

export interface PlacedOrder {
  orderNumber: string
  accessToken: string
  /** The bank's page. Null when there is none, or when it did not open. */
  gatewayUrl: string | null
  gatewayFailed: boolean
  /** Products whose stock changed, for the caller to revalidate. */
  touchedSlugs: string[]
}

const DELIVERY = z.object({
  province: z.string().trim().refine(isProvince),
  city: z.string().trim().min(2),
  line1: z.string().trim().min(5),
  shippingMethodId: z.string().trim().min(1),
})
const DELIVERY_MISSING: Record<keyof z.infer<typeof DELIVERY>, string> = {
  province: 'استان رو انتخاب کن.',
  city: 'شهر رو انتخاب کن.',
  line1: 'آدرس رو کامل بنویس.',
  shippingMethodId: 'روش ارسال رو انتخاب کن.',
}

/** What an order that has to be posted still lacks, by field. */
function missingForDelivery(input: unknown): Record<string, string> {
  const missing: Record<string, string> = {}
  for (const { path } of DELIVERY.safeParse(input).error?.issues ?? []) {
    const field = path[0] as keyof typeof DELIVERY_MISSING
    if (field in DELIVERY_MISSING) missing[field] = DELIVERY_MISSING[field]
  }
  const { gift, giftNoteFa } = input as Record<string, unknown>
  if (gift && !String(giftNoteFa ?? '').trim()) missing.giftNoteFa = 'متن کارت رو بنویس، یا تیک هدیه رو بردار.'
  return missing
}

/**
 * Turns the shopper's cart into an order. Prices, discount and shipping are all
 * worked out here; anything of the kind in the input is ignored.
 */
export async function placeOrder(
  shopper: Shopper,
  account: { email: string } | null,
  input: unknown,
): Promise<Result<PlacedOrder>> {
  const parsed = CheckoutInput.safeParse(input)
  const cart = await readCart(shopper)
  if (!cart.id || cart.lines.length === 0) return fail('سبد خریدت خالیه.')

  // Everything that is missing is said at once, not one round at a time.
  const missing = cart.lines.every((line) => line.isDigital) ? {} : missingForDelivery(input)
  if (!parsed.success || Object.keys(missing).length) {
    const wrong = parsed.success ? {} : invalidFields(parsed.error).fieldErrors
    return fail('چند مورد هنوز کامل نیست.', { ...missing, ...wrong })
  }
  const details = parsed.data

  const allowed = await allow({
    'checkout.phone': details.customerPhone,
    'checkout.cart': cart.id,
    'checkout.ip': shopper.ip,
  })
  if (!allowed) return fail(TOO_MANY)

  // A box somebody never paid for may be the last one: free it before looking.
  await releaseExpiredOrders({ variantIds: cart.lines.map((line) => line.variantId) })

  const giftNoteFa = details.gift ? details.giftNoteFa : undefined
  const priced = await guardedQuote(shopper, cart.id, { ...details, gift: Boolean(giftNoteFa) })
  if (!priced.ok) return priced
  const { allDigital } = priced.data

  const ways = await waysToPay()
  const payBy = details.payBy && ways.includes(details.payBy) ? details.payBy : ways[0]

  let order: Awaited<ReturnType<typeof createOrder>>
  try {
    order = await createOrder({
      cartId: cart.id,
      userId: shopper.userId ?? undefined,
      customerName: details.customerName,
      customerPhone: details.customerPhone,
      customerEmail: details.customerEmail || realEmail(account?.email) || undefined,
      shippingMethodId: allDigital ? undefined : details.shippingMethodId,
      address: allDigital
        ? undefined
        : {
            fullName: details.customerName,
            phone: details.customerPhone,
            province: details.province ?? '',
            city: details.city ?? '',
            line1: details.line1 ?? '',
            ...(details.postalCode ? { postalCode: details.postalCode } : {}),
          },
      couponCode: details.couponCode || undefined,
      noteFa: details.noteFa || undefined,
      giftNoteFa: giftNoteFa || undefined,
      provider: payBy === 'online' ? activeProvider() : 'CARD_TO_CARD',
    })
  } catch (cause) {
    if (cause instanceof StockError) await fitCartToStock(cart.id)
    if (cause instanceof SignInRequiredError) return fail(cause.message, { signIn: cause.message })
    if (cause instanceof CheckoutError) return fail(cause.message)
    throw cause
  }

  // From here on the order exists, and nothing below may report otherwise.
  after(() => notifyOrderPlaced(order.id))

  const wantsGateway = isGateway(order.payments[0].provider)
  const [gatewayUrl] = await Promise.all([
    wantsGateway ? openGateway(order.payments[0], order.orderNumber) : null,
    shopper.userId && !allDigital ? rememberAddress(shopper.userId, details) : null,
  ])
  return ok({
    orderNumber: order.orderNumber,
    accessToken: order.accessToken,
    gatewayUrl,
    gatewayFailed: wantsGateway && !gatewayUrl,
    touchedSlugs: order.items.map((item) => item.productSlug),
  })
}

/**
 * Keeps the address in the buyer's address book, so their next order fills
 * itself in. Best effort: an order that went through is never failed by this.
 */
async function rememberAddress(userId: string, details: CheckoutDetails) {
  try {
    const fields = {
      fullName: details.customerName,
      phone: details.customerPhone,
      province: details.province ?? '',
      city: details.city ?? '',
      line1: details.line1 ?? '',
      postalCode: details.postalCode || null,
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
    await logError('checkout: address book', cause)
  }
}

// ─── Paying ─────────────────────────────────────────────────────────────────

/** «تلاش دوباره»: opens the gateway again for an order that is still unpaid. */
export async function retryPayment(
  shopper: Shopper,
  ref: OrderRef,
): Promise<Result<{ gatewayUrl: string }>> {
  const provider = activeProvider()
  if (!isGateway(provider)) return fail('پرداخت آنلاین الان فعال نیست.')
  const found = await findOwn(shopper, ref)
  if (!found) return fail(NO_SUCH_ORDER)
  if (!(await allow({ 'payment-retry.order': found.id }))) return fail(TOO_MANY)

  // They may already have paid, and closed the page or met a silent gateway.
  await settleOpenPayments({ orderIds: [found.id], alsoFailed: true })
  const order = await findOwn(shopper, ref)
  if (order?.status !== 'PENDING_PAYMENT') return fail('این سفارش دیگه منتظر پرداخت نیست.')
  if (order.payments.some((payment) => payment.unverifiedSince)) {
    return fail(
      'درگاه هنوز جواب نمی‌ده و نتیجه‌ی پرداخت قبلیت معلوم نیست. اگه پول از حسابت کم شده، دوباره پرداخت نکن؛ خودمون پیگیری می‌کنیم.',
    )
  }

  // More time to pay, but an order cannot be kept alive for ever by retrying.
  const latest = order.createdAt.getTime() + 24 * 60 * 60 * 1000
  const wanted = Math.min(inFuture(GATEWAY_HOLD).getTime(), latest)
  const { count } = await db.order.updateMany({
    where: { id: order.id, status: 'PENDING_PAYMENT' },
    data: { expiresAt: new Date(Math.max(wanted, order.expiresAt?.getTime() ?? 0)) },
  })
  if (count !== 1) return fail('این سفارش دیگه منتظر پرداخت نیست.')

  const unused = order.payments.find(
    (payment) =>
      payment.provider === provider && payment.status === 'PENDING' && !payment.authority,
  )
  const payment =
    unused ??
    (await db.payment.create({
      data: {
        orderId: order.id,
        provider,
        status: 'PENDING',
        amountToman: order.totalToman,
      },
    }))
  const gatewayUrl = await openGateway(payment, order.orderNumber)
  return gatewayUrl
    ? ok({ gatewayUrl })
    : fail('درگاه باز نشد. چند دقیقه دیگه دوباره امتحان کن؛ سفارشت محفوظه.')
}

/**
 * Attaches a bank transfer receipt and sends the order for review.
 *
 * Accepted even when the order ran out of time or was cancelled unpaid: the
 * customer says money was sent, so a person has to see it. The order stays
 * closed — its stock may be sold — and is flagged.
 */
export async function submitReceipt(
  shopper: Shopper,
  ref: OrderRef,
  file: File,
  note: string,
): Promise<Result> {
  const order = await findOwn(shopper, ref)
  if (!order) return fail(NO_SUCH_ORDER)

  const closedUnpaid = order.status === 'CANCELLED' && !order.paidAt
  if (!AWAITING_PAYMENT.includes(order.status) && !closedUnpaid) {
    return fail('برای این سفارش نیازی به رسید نیست.')
  }
  if (order.payments.some((p) => p.status === 'AWAITING_REVIEW' && p.receiptUrl)) {
    return fail('رسیدت قبلاً رسیده و در حال بررسیه.')
  }
  if (!(await allow({ 'receipt.order': order.id, 'receipt.ip': shopper.ip }))) return fail(TOO_MANY)

  let receiptUrl: string
  try {
    receiptUrl = await storeReceipt(file)
  } catch (cause) {
    if (cause instanceof UploadError) return fail(cause.message)
    throw cause
  }

  const receipt = {
    receiptUrl,
    receiptNote: note.trim().slice(0, 300) || null,
    status: 'AWAITING_REVIEW' as const,
  }
  await db.$transaction(
    async (tx) => {
      // A rejected receipt keeps its own row, with the reason it was refused.
      const open = order.payments.find(
        (p) => p.provider === 'CARD_TO_CARD' && (p.status === 'PENDING' || p.status === 'AWAITING_REVIEW'),
      )
      if (open) await tx.payment.update({ where: { id: open.id }, data: receipt })
      else {
        await tx.payment.create({
          data: {
            ...receipt,
            orderId: order.id,
            provider: 'CARD_TO_CARD',
            amountToman: order.totalToman,
          },
        })
      }

      const current = await tx.order.findUniqueOrThrow({ where: { id: order.id } })
      const underReview =
        current.status === 'PAYMENT_REVIEW' || (await moveOrder(tx, current, 'PAYMENT_REVIEW'))
      if (!underReview) {
        await tx.order.update({
          where: { id: order.id },
          data: {
            attentionNote:
              'مشتری برای این سفارشِ بسته‌شده رسید فرستاده. رسید رو ببین؛ اگه پول رسیده، با مشتری هماهنگ کن یا مبلغ رو برگردون.',
          },
        })
      }
    },
    { timeout: 20_000, maxWait: 10_000 },
  )
  after(() => notifyReceipt(order.id))
  return ok(null)
}

