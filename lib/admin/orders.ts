import 'server-only'
import { after } from 'next/server'
import { revalidatePath } from 'next/cache'
import type { OrderStatus } from '@prisma/client'
import { attempt, Refused, TX, type AdminActionState, type Staff } from '@/lib/admin/attempt'
import { audit } from '@/lib/audit'
import { db } from '@/lib/db'
import { notifyOrderStatus } from '@/lib/notify'
import { allowedNextStatuses, announceRestock, CARD_HOLD, inFuture, moveOrder } from '@/lib/order-state'
import { statusLabelFa } from '@/lib/order-status'
import { revalidateStorefront } from '@/lib/revalidate'

/** What staff do to orders. The caller has checked that `staff` may. */

const CHANGED_MEANWHILE = 'وضعیت این سفارش همین الان عوض شد. صفحه رو تازه کن.'

function refreshOrder(order: { id: string; orderNumber: string }) {
  after(() => notifyOrderStatus(order.id))
  revalidatePath('/admin/orders')
  revalidatePath(`/admin/orders/${order.orderNumber}`)
}

export async function setOrderStatus(
  staff: Staff,
  orderId: string,
  status: OrderStatus,
  trackingCode?: string,
): Promise<AdminActionState> {
  const order = await db.order.findUnique({ where: { id: orderId }, include: { items: true } })
  if (!order) return { error: 'سفارش پیدا نشد.' }

  if (!allowedNextStatuses(order.status).includes(status)) {
    return {
      error: `از «${statusLabelFa(order.status)}» نمی‌شه مستقیم به «${statusLabelFa(status)}» رفت.`,
    }
  }

  // Shipping without a tracking code leaves the customer with nothing to chase.
  if (status === 'SHIPPED' && !trackingCode && !order.trackingCode) {
    return { error: 'برای ارسال، کد رهگیری رو وارد کن.' }
  }

  const refused = await attempt(() =>
    db.$transaction(async (tx) => {
      const moved = await moveOrder(tx, order, status, {
        data: trackingCode ? { trackingCode } : {},
      })
      if (!moved) throw new Refused(CHANGED_MEANWHILE)

      // Marking an order paid by hand settles the receipt that was waiting.
      if (status === 'PAID') {
        await tx.payment.updateMany({
          where: { orderId, status: 'AWAITING_REVIEW' },
          data: { status: 'APPROVED', reviewedById: staff.id, reviewedAt: new Date() },
        })
      }
      await audit(staff, 'order.status', orderId, {
        order: order.orderNumber,
        from: order.status,
        to: status,
      }, tx)
    }, TX),
  )
  if (refused) return refused

  if (status === 'CANCELLED' || status === 'REFUNDED') {
    announceRestock([orderId])
    await revalidateStorefront(order.items.map((item) => item.productSlug))
  }
  refreshOrder(order)
  return { ok: 'وضعیت سفارش به‌روز شد.' }
}

/**
 * Approving or rejecting a card-to-card receipt.
 *
 * Approving also has to move the order to PAID. When the order is closed that
 * is refused as a whole: its stock has gone back and may be sold.
 */
export async function reviewPayment(
  staff: Staff,
  paymentId: string,
  decision: 'approve' | 'reject',
  reason?: string,
): Promise<AdminActionState> {
  const payment = await db.payment.findUnique({ where: { id: paymentId }, include: { order: true } })
  if (!payment) return { error: 'پرداخت پیدا نشد.' }

  if (decision === 'reject' && !reason) {
    return { error: 'دلیل رد کردن رو بنویس تا مشتری بدونه چیکار کنه.' }
  }

  const { order } = payment
  const refused = await attempt(() =>
    db.$transaction(async (tx) => {
      const { count } = await tx.payment.updateMany({
        where: { id: paymentId, provider: 'CARD_TO_CARD', status: { in: ['PENDING', 'AWAITING_REVIEW'] } },
        data: {
          status: decision === 'approve' ? 'APPROVED' : 'REJECTED',
          reviewedById: staff.id,
          reviewedAt: new Date(),
          rejectionReason: decision === 'reject' ? reason : null,
        },
      })
      if (count !== 1) throw new Refused('این پرداخت قبلاً بررسی شده.')

      if (decision === 'approve') {
        if (!allowedNextStatuses(order.status).includes('PAID')) {
          throw new Refused(
            `این سفارش «${statusLabelFa(order.status)}» است و دیگه نمی‌شه پرداختش رو تأیید کرد. اگه پول رسیده، با مشتری هماهنگ کن یا مبلغ رو برگردون.`,
          )
        }
        if (!(await moveOrder(tx, order, 'PAID'))) throw new Refused(CHANGED_MEANWHILE)
      } else if (order.status === 'PAYMENT_REVIEW') {
        // Back to the start, with a day to upload a better receipt.
        if (!(await moveOrder(tx, order, 'PENDING_PAYMENT'))) throw new Refused(CHANGED_MEANWHILE)
      } else if (order.status === 'PENDING_PAYMENT') {
        await tx.order.updateMany({
          where: { id: order.id, status: 'PENDING_PAYMENT' },
          data: { expiresAt: inFuture(CARD_HOLD) },
        })
      }
      await audit(
        staff,
        decision === 'approve' ? 'payment.approve' : 'payment.reject',
        paymentId,
        { order: order.orderNumber, amountToman: payment.amountToman, ...(reason ? { reason } : {}) },
        tx,
      )
    }, TX),
  )
  if (refused) return refused

  refreshOrder(order)
  return { ok: decision === 'approve' ? 'پرداخت تأیید شد.' : 'رسید رد شد.' }
}
