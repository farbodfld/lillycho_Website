import 'server-only'
import { randomBytes } from 'node:crypto'
import { Prisma, type CouponType, type PaymentProvider } from '@prisma/client'
import { tooFew } from '@/lib/cart-view'
import { db } from '@/lib/db'
import { toPersianDigits } from '@/lib/format'
import { CARD_HOLD, GATEWAY_HOLD, inFuture } from '@/lib/order-state'
import { isGateway } from '@/lib/payment'
import { getGiftCardPrice } from '@/lib/settings'

/**
 * Turning a cart into an order.
 *
 * This is the one place in the shop where getting it wrong costs real money, so
 * it is deliberately paranoid:
 *
 *   * Every line is **re-priced from the database** inside the transaction.
 *     Whatever the browser thought something cost is never consulted.
 *   * Stock is decremented with a **conditional update** — `stock >= quantity`
 *     in the WHERE clause — and the transaction aborts if the row count is not
 *     what we expected. Two people buying the last box at the same moment means
 *     one of them gets told it sold out, not that stock goes to -1.
 *   * The coupon is re-validated in the same transaction and its use taken with
 *     a conditional update too, so a single-use code cannot be spent twice.
 *   * The payment row is created in the same transaction. Whatever happens at
 *     the gateway afterwards, an order never exists without one.
 */

export class CheckoutError extends Error {}
/** There is less on the shelf than the cart asks for. */
export class StockError extends CheckoutError {}
/** Digital items are delivered into an account, so they need one. */
export class SignInRequiredError extends CheckoutError {}

export const DIGITAL_NEEDS_ACCOUNT =
  'دسترسی دوره به حساب کاربری وصل می‌شه. اول وارد حسابت شو، بعد سفارش رو ثبت کن.'

export interface CheckoutInput {
  cartId: string
  userId?: string
  customerName: string
  customerPhone: string
  customerEmail?: string
  shippingMethodId?: string
  address?: {
    fullName: string
    phone: string
    province: string
    city: string
    line1: string
    postalCode?: string
  }
  couponCode?: string
  noteFa?: string
  /** The text for the gift card. Left out: no card. */
  giftNoteFa?: string
  provider: PaymentProvider
}

/** Short, unambiguous, quotable over the phone. No 0/O or 1/I. */
function orderNumber(): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
  const bytes = randomBytes(6)
  let out = ''
  for (const byte of bytes) out += alphabet[byte % alphabet.length]
  return `LC-${out}`
}

function discountFor(type: CouponType, value: number, subtotal: number): number {
  const raw = type === 'PERCENT' ? Math.floor((subtotal * value) / 100) : value
  // A discount can never exceed the basket, or an order could total below zero.
  return Math.max(0, Math.min(raw, subtotal))
}

/**
 * Prices a cart without committing anything — used to show totals on the
 * checkout page. Deliberately shares `discountFor` with the real thing so the
 * quoted total and the charged total cannot drift apart.
 */
export async function quoteCart(
  cartId: string,
  { couponCode, shippingMethodId, gift }: { couponCode?: string; shippingMethodId?: string; gift?: boolean } = {},
) {
  const [items, giftCardPrice] = await Promise.all([
    db.cartItem.findMany({
      where: { cartId },
      include: { variant: { include: { product: true } } },
    }),
    gift ? getGiftCardPrice() : 0,
  ])

  const lines = items.map((item) => ({
    variantId: item.variantId,
    quantity: Math.min(item.quantity, Math.max(item.variant.stock, 0)),
    unitPriceToman: item.variant.priceToman,
    isDigital: item.variant.product.isDigital,
  }))

  const subtotalToman = lines.reduce((sum, l) => sum + l.unitPriceToman * l.quantity, 0)
  const allDigital = lines.length > 0 && lines.every((l) => l.isDigital)

  let discountToman = 0
  let couponError: string | null = null
  if (couponCode) {
    const coupon = await findUsableCoupon(couponCode, subtotalToman)
    if ('error' in coupon) couponError = coupon.error
    else discountToman = discountFor(coupon.type, coupon.value, subtotalToman)
  }

  let shippingToman = 0
  if (!allDigital && shippingMethodId) {
    const method = await db.shippingMethod.findFirst({
      where: { id: shippingMethodId, isActive: true },
    })
    if (method) {
      const free = method.freeOverToman !== null && subtotalToman >= method.freeOverToman
      shippingToman = free ? 0 : method.costToman
    }
  }

  // Nothing is posted for a digital order, so there is no box to put a card in.
  const giftCardToman = allDigital ? 0 : giftCardPrice

  return {
    lines,
    subtotalToman,
    discountToman,
    shippingToman,
    giftCardToman,
    totalToman: Math.max(0, subtotalToman - discountToman) + shippingToman + giftCardToman,
    allDigital,
    couponError,
  }
}

type UsableCoupon = { id: string; type: CouponType; value: number }

async function findUsableCoupon(
  code: string,
  subtotal: number,
  client: Prisma.TransactionClient = db,
): Promise<UsableCoupon | { error: string }> {
  const coupon = await client.coupon.findUnique({ where: { code: code.trim().toUpperCase() } })
  if (!coupon || !coupon.isActive) return { error: 'این کد تخفیف معتبر نیست.' }

  const now = new Date()
  if (coupon.startsAt && coupon.startsAt > now) return { error: 'این کد هنوز فعال نشده.' }
  if (coupon.endsAt && coupon.endsAt < now) return { error: 'این کد منقضی شده.' }
  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
    return { error: 'ظرفیت این کد تموم شده.' }
  }
  if (coupon.minSubtotalToman !== null && subtotal < coupon.minSubtotalToman) {
    return { error: 'مبلغ سبد برای این کد کافی نیست.' }
  }

  return { id: coupon.id, type: coupon.type, value: coupon.value }
}

export async function createOrder(input: CheckoutInput) {
  const giftCardPrice = input.giftNoteFa ? await getGiftCardPrice() : 0
  return db.$transaction(
    async (tx) => {
      // Locks the cart: a double click queues here and then finds it empty.
      await tx.cart.update({ where: { id: input.cartId }, data: { updatedAt: new Date() } })

      const items = await tx.cartItem.findMany({
        where: { cartId: input.cartId },
        // Stock is taken in one order everywhere, so two orders cannot deadlock.
        orderBy: { variantId: 'asc' },
        include: {
          variant: {
            include: {
              product: { include: { category: true, images: { orderBy: { sortOrder: 'asc' }, take: 1 } } },
            },
          },
        },
      })

      if (items.length === 0) throw new CheckoutError('سبد خریدت خالیه.')

      // --- Price from the database, never from the request ------------------
      const lines = items.map((item) => {
        const { variant } = item
        if (!variant.isActive || !variant.product.isActive || !variant.product.category.isActive) {
          throw new CheckoutError(`«${variant.product.nameFa}» دیگه در دسترس نیست.`)
        }
        if (variant.stock < item.quantity) {
          throw new StockError(
            variant.stock > 0
              ? `از «${variant.product.nameFa}» فقط ${toPersianDigits(variant.stock)} تا موجوده. سبدت به‌روز شد؛ اگه همین تعداد خوبه دوباره ثبت کن.`
              : `«${variant.product.nameFa}» تموم شده. از سبد حذفش کن تا بقیه ثبت بشه.`,
          )
        }
        return {
          variant,
          quantity: item.quantity,
          unitPriceToman: variant.priceToman,
          lineTotalToman: variant.priceToman * item.quantity,
        }
      })

      const few = tooFew(
        lines.map(({ variant: { product }, quantity }) => ({
          productSlug: product.slug,
          productNameFa: product.nameFa,
          minQuantity: product.isDigital ? 1 : product.minQuantity,
          quantity,
        })),
      )
      if (few) throw new CheckoutError(few)

      const subtotalToman = lines.reduce((sum, l) => sum + l.lineTotalToman, 0)
      const allDigital = lines.every((l) => l.variant.product.isDigital)

      if (!input.userId && lines.some((l) => l.variant.product.isDigital)) {
        throw new SignInRequiredError(DIGITAL_NEEDS_ACCOUNT)
      }

      // --- Coupon ------------------------------------------------------------
      let discountToman = 0
      let couponId: string | null = null
      let couponCode: string | null = null

      if (input.couponCode) {
        const coupon = await findUsableCoupon(input.couponCode, subtotalToman, tx)
        if ('error' in coupon) throw new CheckoutError(coupon.error)
        discountToman = discountFor(coupon.type, coupon.value, subtotalToman)
        couponId = coupon.id
        couponCode = input.couponCode.trim().toUpperCase()
      }

      // --- Shipping ----------------------------------------------------------
      let shippingToman = 0
      let shippingMethodNameFa: string | null = null

      if (!allDigital) {
        if (!input.shippingMethodId) throw new CheckoutError('روش ارسال رو انتخاب کن.')
        const method = await tx.shippingMethod.findFirst({
          where: { id: input.shippingMethodId, isActive: true },
        })
        if (!method) throw new CheckoutError('این روش ارسال در دسترس نیست.')
        const free = method.freeOverToman !== null && subtotalToman >= method.freeOverToman
        shippingToman = free ? 0 : method.costToman
        shippingMethodNameFa = method.nameFa
        if (!input.address) throw new CheckoutError('آدرس تحویل رو کامل کن.')
      }

      const giftNoteFa = allDigital ? null : input.giftNoteFa || null
      const giftCardToman = giftNoteFa ? giftCardPrice : 0
      const totalToman = Math.max(0, subtotalToman - discountToman) + shippingToman + giftCardToman

      // --- Take the stock ----------------------------------------------------
      // Conditional on there still being enough. If someone else got there
      // first, `count` is 0 and the whole transaction rolls back.
      for (const line of lines) {
        const taken = await tx.productVariant.updateMany({
          where: { id: line.variant.id, stock: { gte: line.quantity } },
          data: { stock: { decrement: line.quantity } },
        })
        if (taken.count !== 1) {
          throw new StockError(
            `«${line.variant.product.nameFa}» همین الان تموم شد. سبدت رو دوباره نگاه کن.`,
          )
        }
      }

      if (couponId) {
        const used = await tx.coupon.updateMany({
          where: {
            id: couponId,
            isActive: true,
            OR: [{ maxUses: null }, { usedCount: { lt: db.coupon.fields.maxUses } }],
          },
          data: { usedCount: { increment: 1 } },
        })
        if (used.count !== 1) throw new CheckoutError('ظرفیت این کد تموم شده.')
      }

      // --- The order ---------------------------------------------------------
      const { provider } = input
      const order = await tx.order.create({
        data: {
          orderNumber: orderNumber(),
          status: 'PENDING_PAYMENT',
          accessToken: randomBytes(24).toString('base64url'),
          expiresAt: inFuture(isGateway(provider) ? GATEWAY_HOLD : CARD_HOLD),
          payments: { create: { provider, status: 'PENDING', amountToman: totalToman } },
          userId: input.userId ?? null,
          customerName: input.customerName,
          customerPhone: input.customerPhone,
          customerEmail: input.customerEmail ?? null,
          addressSnapshot: input.address ? (input.address as Prisma.InputJsonValue) : Prisma.DbNull,
          shippingMethodId: input.shippingMethodId ?? null,
          shippingMethodNameFa,
          couponId,
          couponCode,
          subtotalToman,
          discountToman,
          shippingToman,
          giftCardToman,
          totalToman,
          noteFa: input.noteFa ?? null,
          giftNoteFa,
          items: {
            create: lines.map((line) => ({
              variantId: line.variant.id,
              productSlug: line.variant.product.slug,
              productNameFa: line.variant.product.nameFa,
              optionsSnapshot: line.variant.options as Prisma.InputJsonValue,
              imageUrl: line.variant.product.images[0]?.url ?? null,
              unitPriceToman: line.unitPriceToman,
              quantity: line.quantity,
              lineTotalToman: line.lineTotalToman,
              isDigital: line.variant.product.isDigital,
            })),
          },
        },
        include: { items: true, payments: true },
      })

      // The cart has become an order; emptying it here means a refresh of the
      // checkout page cannot create a second one.
      await tx.cartItem.deleteMany({ where: { cartId: input.cartId } })
      await tx.cart.update({ where: { id: input.cartId }, data: { giftNoteFa: null } })

      return order
    },
    // Supabase's pooler plus a cold start can make the default 5s too tight.
    { timeout: 20_000, maxWait: 10_000, isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
  )
}
