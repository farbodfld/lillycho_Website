import 'server-only'
import { after } from 'next/server'
import type { Payment, Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { logError } from '@/lib/log'
import { notifyOrderStatus } from '@/lib/notify'
import { CARD_HOLD, GATEWAY_HOLD, moveOrder } from '@/lib/order-state'
import { driverOf, GATEWAYS } from '@/lib/payment'

const callbackUrl = () =>
  `${process.env.BETTER_AUTH_URL ?? 'http://localhost:3000'}/api/payment/callback`

/**
 * Sends a waiting payment to the gateway. Returns where the buyer goes next, or
 * null when the gateway did not open — the order and its payment row are
 * already saved by then, so the buyer can try again.
 */
export async function openGateway(
  payment: Pick<Payment, 'id' | 'provider' | 'amountToman'>,
  orderNumber: string,
): Promise<string | null> {
  try {
    const { authority, redirectUrl } = await driverOf(payment.provider).start({
      orderNumber,
      amountToman: payment.amountToman,
      callbackUrl: callbackUrl(),
    })
    await db.payment.update({ where: { id: payment.id }, data: { authority } })
    return redirectUrl
  } catch (cause) {
    await logError('gateway start', cause)
    return null
  }
}

type GatewayPayment = Pick<
  Payment,
  'id' | 'orderId' | 'provider' | 'authority' | 'amountToman' | 'unverifiedSince'
>

/**
 * Asks the gateway about a payment and records the answer.
 *
 * Safe to repeat and to run twice at once: approving is conditional on the
 * payment not being approved yet. Money that turns out to belong to an order
 * that is no longer waiting for it is recorded and flagged for the admin.
 */
export async function settleGatewayPayment(
  payment: GatewayPayment,
): Promise<'paid' | 'refused' | 'unreachable'> {
  const answer = await driverOf(payment.provider).verify({
    authority: payment.authority ?? '',
    amountToman: payment.amountToman,
  })

  if (answer.status === 'refused') {
    await db.payment.updateMany({
      where: { id: payment.id, status: 'PENDING' },
      data: { status: 'FAILED', rejectionReason: answer.message, unverifiedSince: null },
    })
    return 'refused'
  }

  if (answer.status === 'unreachable') {
    const since = payment.unverifiedSince ?? new Date()
    const { count } = await db.payment.updateMany({
      where: { id: payment.id, status: { in: ['PENDING', 'FAILED'] } },
      data: { status: 'PENDING', unverifiedSince: since },
    })
    // Half an hour more, then the expiry sweep asks again — but no longer than a
    // day in all, so a gateway that stays away cannot hold stock for ever.
    const keepUntil = new Date(Math.min(Date.now() + GATEWAY_HOLD, since.getTime() + CARD_HOLD))
    if (count === 1) {
      await db.order.updateMany({
        where: { id: payment.orderId, status: 'PENDING_PAYMENT', expiresAt: { lt: keepUntil } },
        data: { expiresAt: keepUntil },
      })
    }
    return 'unreachable'
  }

  const newlyPaid = await db.$transaction(
    async (tx) => {
      const { count } = await tx.payment.updateMany({
        where: { id: payment.id, status: { not: 'APPROVED' } },
        data: {
          status: 'APPROVED',
          refId: answer.refId ?? null,
          cardPan: answer.cardPan ?? null,
          rejectionReason: null,
          unverifiedSince: null,
        },
      })
      if (count === 0) return false

      const order = await tx.order.findUniqueOrThrow({ where: { id: payment.orderId } })
      const moved = await moveOrder(tx, order, 'PAID')
      if (!moved || order.status === 'PAYMENT_REVIEW') {
        const why = moved
          ? 'این سفارش با درگاه پرداخت شد، ولی رسید کارت‌به‌کارت هم داره. شاید دو بار پرداخت شده باشه.'
          : 'پول این سفارش از درگاه رسید، ولی سفارش دیگه منتظر پرداخت نبود (لغو شده، مهلتش گذشته یا قبلاً پرداخت شده). با مشتری هماهنگ کن یا مبلغ رو برگردون.'
        await tx.order.update({
          where: { id: order.id },
          data: { attentionNote: answer.refId ? `${why} کد پیگیری: ${answer.refId}` : why },
        })
      }
      return moved
    },
    { timeout: 20_000, maxWait: 10_000 },
  )

  if (newlyPaid) after(() => notifyOrderStatus(payment.orderId))
  return 'paid'
}

/**
 * Asks about payments that were opened and never settled: the buyer closed the
 * page after paying, or the gateway did not answer.
 *
 * With orders: everything open on those. `alsoFailed` adds payments already
 * marked failed, for the two moments when being wrong costs money: cancelling
 * the order, and sending the buyer to pay again. Without orders: whatever the
 * gateway once failed to answer about, newest first.
 */
export async function settleOpenPayments(
  options: { orderIds?: string[]; alsoFailed?: boolean; take?: number } = {},
) {
  const about: Prisma.PaymentWhereInput = options.orderIds
    ? { orderId: { in: options.orderIds } }
    : { unverifiedSince: { not: null } }
  const open = await db.payment.findMany({
    where: {
      ...about,
      provider: { in: GATEWAYS },
      status: { in: options.alsoFailed ? ['PENDING', 'FAILED'] : ['PENDING'] },
      authority: { not: null },
    },
    orderBy: { createdAt: 'desc' },
    take: options.take ?? 50,
  })
  // A few at a time: each may take a connection, and there are not many.
  for (let i = 0; i < open.length; i += 5) {
    await Promise.all(open.slice(i, i + 5).map((payment) => settleGatewayPayment(payment)))
  }
  return open.length
}
