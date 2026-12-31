'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { OrderStatus } from '@prisma/client'
import type { AdminActionState } from '@/lib/admin/attempt'
import { reviewPayment, setOrderStatus } from '@/lib/admin/orders'
import { db } from '@/lib/db'
import { audit } from '@/lib/audit'
import { requireAdmin } from '@/lib/auth/dal'

/**
 * Admin order operations.
 *
 * Every one starts with `requireAdmin()`. A Server Action is a public POST
 * endpoint; the fact that only the admin panel renders a button for it is not
 * what keeps a customer from calling it.
 *
 * The changes themselves are in lib/admin/orders.ts. What an order may become
 * next is decided in lib/order-state.ts and nowhere else.
 */

export type { AdminActionState }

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

  return setOrderStatus(admin, orderId, status, trackingCode)
}

const ReviewInput = z.object({
  paymentId: z.string().min(1),
  decision: z.enum(['approve', 'reject']),
  reason: z.string().trim().max(300).optional(),
})

export async function reviewPaymentAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await requireAdmin()

  const parsed = ReviewInput.safeParse(Object.fromEntries(formData))
  if (!parsed.success) return { error: 'ورودی نامعتبره.' }
  const { paymentId, decision, reason } = parsed.data

  return reviewPayment(admin, paymentId, decision, reason)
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
