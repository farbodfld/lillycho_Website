import 'server-only'
import { after } from 'next/server'
import type { Payment } from '@prisma/client'
import { db } from '@/lib/db'
import { notifyOrderStatus } from '@/lib/notify'
import { CARD_HOLD, inFuture, moveOrder } from '@/lib/order-state'
import { startZarinpal, verifyZarinpal } from '@/lib/payment/zarinpal'

/**
 * Sends a waiting payment to the gateway. Returns where the buyer goes next, or
 * null when the gateway did not open — the order and its payment row are
 * already saved by then, so the buyer can try again.
 */
export async function openGateway(
  payment: { id: string; amountToman: number },
  orderNumber: string,
): Promise<string | null> {
  try {
    const { authority, redirectUrl } = await startZarinpal({
      orderNumber,
      amountToman: payment.amountToman,
    })
    await db.payment.update({ where: { id: payment.id }, data: { authority } })
    return redirectUrl
  } catch (cause) {
    console.error('[payment] the gateway did not start', cause)
    return null
  }
}

type GatewayPayment = Pick<Payment, 'id' | 'orderId' | 'authority' | 'amountToman'>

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
  const answer = await verifyZarinpal({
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
    const { count } = await db.payment.updateMany({
      where: { id: payment.id, status: { in: ['PENDING', 'FAILED'] }, unverifiedSince: null },
      data: { status: 'PENDING', unverifiedSince: new Date() },
    })
    // The first time only, so an endless outage cannot hold stock for ever.
    if (count === 1) {
      await db.order.updateMany({
        where: { id: payment.orderId, status: 'PENDING_PAYMENT' },
        data: { expiresAt: inFuture(CARD_HOLD) },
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
 * Asks again about payments the gateway could not be reached for: when the
 * buyer or the admin opens the order, and once a day for the rest.
 */
export async function settleUnverified(options: { orderId?: string; take?: number } = {}) {
  const waiting = await db.payment.findMany({
    where: {
      provider: 'ZARINPAL',
      status: 'PENDING',
      unverifiedSince: { not: null },
      authority: { not: null },
      ...(options.orderId ? { orderId: options.orderId } : {}),
    },
    orderBy: { unverifiedSince: 'desc' },
    take: options.take ?? 5,
  })
  await Promise.all(waiting.map((payment) => settleGatewayPayment(payment)))
  return waiting.length
}

