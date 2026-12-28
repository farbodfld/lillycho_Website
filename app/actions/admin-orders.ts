'use server'

import { after } from 'next/server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { OrderStatus } from '@prisma/client'
import { db } from '@/lib/db'
import { audit } from '@/lib/audit'
import { requireAdmin } from '@/lib/auth/dal'
import { notifyOrderStatus } from '@/lib/notify'
import { allowedNextStatuses, announceRestock, CARD_HOLD, inFuture, moveOrder } from '@/lib/order-state'
import { statusLabelFa } from '@/lib/order-status'
import { revalidateStorefront } from '@/lib/revalidate'

/**
 * Admin order operations.
 *
 * Every one starts with `requireAdmin()`. A Server Action is a public POST
 * endpoint; the fact that only the admin panel renders a button for it is not
 * what keeps a customer from calling it.
 *
 * What an order may become next, and what that does to stock and coupons, is
 * decided in lib/order-state.ts and nowhere else.
 */

export interface AdminActionState {
  error?: string
  ok?: string
}

/** Thrown inside a transaction to undo it and tell the admin why. */
class Refused extends Error {}

const CHANGED_MEANWHILE = 'وضعیت این سفارش همین الان عوض شد. صفحه رو تازه کن.'
const TX = { timeout: 20_000, maxWait: 10_000 }

/** Runs a transaction; a `Refused` becomes the message the admin sees. */
async function attempt(task: () => Promise<unknown>): Promise<AdminActionState | null> {
  try {
    await task()
    return null
  } catch (cause) {
    if (cause instanceof Refused) return { error: cause.message }
    throw cause
  }
}

function refreshOrder(order: { id: string; orderNumber: string }) {
  after(() => notifyOrderStatus(order.id))
  revalidatePath('/admin/orders')
  revalidatePath(`/admin/orders/${order.orderNumber}`)
}

const StatusInput = z.object({
  orderId: z.string().min(1),
  status: z.enum(OrderStatus),
  trackingCode: z.string().trim().max(60).optional(),
})

export async function setOrderStatusAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await requireAdmin()

  const parsed = StatusInput.safeParse(Object.fromEntries(formData))
  if (!parsed.success) return { error: 'ورودی نامعتبره.' }
  const { orderId, status, trackingCode } = parsed.data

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
          data: { status: 'APPROVED', reviewedById: admin.id, reviewedAt: new Date() },
        })
      }
      await audit(admin, 'order.status', orderId, {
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

const ReviewInput = z.object({
  paymentId: z.string().min(1),
  decision: z.enum(['approve', 'reject']),
  reason: z.string().trim().max(300).optional(),
})

/**
 * Approving or rejecting a card-to-card receipt.
 *
 * Approving also has to move the order to PAID. When the order is closed that
 * is refused as a whole: its stock has gone back and may be sold.
 */
export async function reviewPaymentAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await requireAdmin()

  const parsed = ReviewInput.safeParse(Object.fromEntries(formData))
  if (!parsed.success) return { error: 'ورودی نامعتبره.' }
  const { paymentId, decision, reason } = parsed.data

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
          reviewedById: admin.id,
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
        admin,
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

/** Marks a flagged order as dealt with. What the flag said stays in the log. */
export async function clearAttentionAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await requireAdmin()
  const order = await db.order.findUnique({ where: { id: String(formData.get('orderId') ?? '') } })
  if (!order) return { error: 'سفارش پیدا نشد.' }

  await db.order.update({ where: { id: order.id }, data: { attentionNote: null } })
  await audit(admin, 'order.attention.clear', order.id, {
    order: order.orderNumber,
    note: order.attentionNote,
  })
  revalidatePath('/admin/orders')
  revalidatePath(`/admin/orders/${order.orderNumber}`)
  return { ok: 'بسته شد.' }
}

/** Records the access link for a digital purchase — currently the course. */
export async function grantDigitalAccessAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await requireAdmin()

  const orderId = String(formData.get('orderId') ?? '')
  const productId = String(formData.get('productId') ?? '')
  const accessUrl = String(formData.get('accessUrl') ?? '').trim()
  const note = String(formData.get('note') ?? '').trim()

  if (!/^https?:\/\/\S+$/.test(accessUrl)) return { error: 'لینک دسترسی رو کامل وارد کن.' }

  const order = await db.order.findUnique({ where: { id: orderId } })
  if (!order) return { error: 'سفارش پیدا نشد.' }
  if (!order.userId) return { error: 'این سفارش به حساب کاربری وصل نیست.' }

  await db.digitalGrant.upsert({
    where: { orderId_productId: { orderId, productId } },
    update: { accessUrl, note: note || null, grantedById: admin.id },
    create: {
      orderId,
      productId,
      userId: order.userId,
      accessUrl,
      note: note || null,
      grantedById: admin.id,
    },
  })

  await audit(admin, 'digital.grant', orderId, { order: order.orderNumber, productId })

  revalidatePath(`/admin/orders/${order.orderNumber}`)
  return { ok: 'دسترسی ثبت شد.' }
}
