'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import type { OrderStatus } from '@prisma/client'
import { db } from '@/lib/db'
import { requireAdmin } from '@/lib/auth/dal'
import { notifyOrderStatus, notifyRestock } from '@/lib/notify'

/**
 * Admin order operations.
 *
 * Every one starts with `requireAdmin()`. A Server Action is a public POST
 * endpoint; the fact that only the admin panel renders a button for it is not
 * what keeps a customer from calling it.
 */

export interface AdminActionState {
  error?: string
  ok?: string
}

/** Which transitions are allowed from where. */
const NEXT_STATUS: Record<OrderStatus, OrderStatus[]> = {
  PENDING_PAYMENT: ['PAYMENT_REVIEW', 'PAID', 'CANCELLED'],
  PAYMENT_REVIEW: ['PAID', 'PENDING_PAYMENT', 'CANCELLED'],
  PAID: ['PREPARING', 'CANCELLED', 'REFUNDED'],
  PREPARING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: ['REFUNDED'],
  CANCELLED: [],
  REFUNDED: [],
}

export const allowedNextStatuses = async (status: OrderStatus) => NEXT_STATUS[status]

/**
 * Puts stock back when an order is called off.
 *
 * Without this, a cancelled order quietly destroys inventory: the stock came
 * out at checkout and nothing ever puts it back. Anyone waiting on «خبرم کن»
 * is told the moment it returns.
 */
async function restock(orderId: string) {
  const items = await db.orderItem.findMany({
    where: { orderId, variantId: { not: null } },
    select: { variantId: true, quantity: true },
  })

  for (const item of items) {
    if (!item.variantId) continue
    await db.productVariant.update({
      where: { id: item.variantId },
      data: { stock: { increment: item.quantity } },
    })
    await notifyRestock(item.variantId)
  }
}

const StatusInput = z.object({
  orderId: z.string().min(1),
  status: z.enum([
    'PENDING_PAYMENT',
    'PAYMENT_REVIEW',
    'PAID',
    'PREPARING',
    'SHIPPED',
    'DELIVERED',
    'CANCELLED',
    'REFUNDED',
  ]),
  trackingCode: z.string().trim().max(60).optional(),
})

export async function setOrderStatusAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  await requireAdmin()

  const parsed = StatusInput.safeParse(Object.fromEntries(formData))
  if (!parsed.success) return { error: 'ورودی نامعتبره.' }
  const { orderId, status, trackingCode } = parsed.data

  const order = await db.order.findUnique({ where: { id: orderId } })
  if (!order) return { error: 'سفارش پیدا نشد.' }

  if (!NEXT_STATUS[order.status].includes(status)) {
    return { error: `از «${order.status}» نمی‌شه مستقیم به «${status}» رفت.` }
  }

  // Shipping without a tracking code leaves the customer with nothing to chase.
  if (status === 'SHIPPED' && !trackingCode && !order.trackingCode) {
    return { error: 'برای ارسال، کد رهگیری رو وارد کن.' }
  }

  const now = new Date()
  await db.order.update({
    where: { id: orderId },
    data: {
      status,
      ...(trackingCode ? { trackingCode } : {}),
      ...(status === 'PAID' && !order.paidAt ? { paidAt: now } : {}),
      ...(status === 'SHIPPED' ? { shippedAt: now } : {}),
      ...(status === 'DELIVERED' ? { deliveredAt: now } : {}),
      ...(status === 'CANCELLED' ? { cancelledAt: now } : {}),
    },
  })

  if (status === 'CANCELLED' || status === 'REFUNDED') await restock(orderId)

  await notifyOrderStatus(orderId)
  revalidatePath('/admin/orders')
  revalidatePath(`/admin/orders/${order.orderNumber}`)
  revalidatePath(`/order/${order.orderNumber}`)

  return { ok: 'وضعیت سفارش به‌روز شد.' }
}

const ReviewInput = z.object({
  paymentId: z.string().min(1),
  decision: z.enum(['approve', 'reject']),
  reason: z.string().trim().max(300).optional(),
})

/** Approving or rejecting a card-to-card receipt. */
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
  if (payment.status === 'APPROVED') return { error: 'این پرداخت قبلاً تأیید شده.' }

  if (decision === 'reject' && !reason) {
    return { error: 'دلیل رد کردن رو بنویس تا مشتری بدونه چیکار کنه.' }
  }

  await db.$transaction(async (tx) => {
    await tx.payment.update({
      where: { id: paymentId },
      data: {
        status: decision === 'approve' ? 'APPROVED' : 'REJECTED',
        reviewedById: admin.id,
        reviewedAt: new Date(),
        rejectionReason: decision === 'reject' ? (reason ?? null) : null,
      },
    })

    await tx.order.update({
      where: { id: payment.orderId },
      data:
        decision === 'approve'
          ? { status: 'PAID', paidAt: new Date() }
          : // Back to the start so the customer can upload a better receipt.
            { status: 'PENDING_PAYMENT' },
    })
  })

  await notifyOrderStatus(payment.orderId)
  revalidatePath('/admin/orders')
  revalidatePath(`/admin/orders/${payment.order.orderNumber}`)
  revalidatePath(`/order/${payment.order.orderNumber}`)

  return { ok: decision === 'approve' ? 'پرداخت تأیید شد.' : 'رسید رد شد.' }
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

  if (!accessUrl.startsWith('http')) return { error: 'لینک دسترسی رو کامل وارد کن.' }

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

  revalidatePath(`/admin/orders/${order.orderNumber}`)
  return { ok: 'دسترسی ثبت شد.' }
}
