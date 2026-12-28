import 'server-only'
import { after } from 'next/server'
import type { OrderStatus, Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { notifyRestock } from '@/lib/notify'

/**
 * The order state machine.
 *
 * Every change of an order's status goes through `moveOrder`: the admin panel,
 * the gateway callback, a receipt upload and the expiry sweep. The update is
 * conditional on the status it was decided from, so when two of them act at the
 * same moment one wins and the other is told no. That is also what makes stock
 * and coupon uses come back exactly once.
 */
const NEXT_STATUS: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING_PAYMENT: ['PAYMENT_REVIEW', 'PAID', 'CANCELLED'],
  PAYMENT_REVIEW: ['PAID', 'PENDING_PAYMENT', 'CANCELLED'],
  PAID: ['PREPARING', 'CANCELLED', 'REFUNDED'],
  PREPARING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: ['REFUNDED'],
  CANCELLED: [],
  REFUNDED: [],
}

export const allowedNextStatuses = (status: OrderStatus) => NEXT_STATUS[status]

export const AWAITING_PAYMENT: OrderStatus[] = ['PENDING_PAYMENT', 'PAYMENT_REVIEW']

/** After this the box has left the shop, and a refund does not refill a shelf. */
const GOODS_STILL_HERE: OrderStatus[] = [...AWAITING_PAYMENT, 'PAID', 'PREPARING']

const HOUR = 60 * 60 * 1000
/** How long an unpaid order may keep its stock. */
export const GATEWAY_HOLD = HOUR / 2
export const CARD_HOLD = 24 * HOUR
export const inFuture = (ms: number) => new Date(Date.now() + ms)

type Order = { id: string; status: OrderStatus; couponId: string | null }

const stampFor = (to: OrderStatus): Prisma.OrderUpdateManyMutationInput => {
  const now = new Date()
  switch (to) {
    case 'PENDING_PAYMENT':
      return { expiresAt: inFuture(CARD_HOLD) }
    case 'PAID':
      return { paidAt: now }
    case 'SHIPPED':
      return { shippedAt: now }
    case 'DELIVERED':
      return { deliveredAt: now }
    case 'CANCELLED':
      return { cancelledAt: now }
    default:
      return {}
  }
}

/**
 * Moves an order on, or returns false when that is not allowed or someone else
 * moved it first. `only` adds conditions that must still hold at that moment.
 */
export async function moveOrder(
  tx: Prisma.TransactionClient,
  order: Order,
  to: OrderStatus,
  options: { data?: Prisma.OrderUpdateManyMutationInput; only?: Prisma.OrderWhereInput } = {},
): Promise<boolean> {
  if (!NEXT_STATUS[order.status].includes(to)) return false

  const { count } = await tx.order.updateMany({
    where: { ...options.only, id: order.id, status: order.status },
    data: { status: to, ...stampFor(to), ...options.data },
  })
  if (count !== 1) return false

  if (to === 'CANCELLED' || to === 'REFUNDED') {
    if (GOODS_STILL_HERE.includes(order.status)) await restock(tx, order.id)
    // A code spent on an order nobody paid for was not used.
    if (order.couponId && AWAITING_PAYMENT.includes(order.status)) {
      await tx.coupon.updateMany({
        where: { id: order.couponId, usedCount: { gt: 0 } },
        data: { usedCount: { decrement: 1 } },
      })
    }
  }
  return true
}

async function restock(tx: Prisma.TransactionClient, orderId: string) {
  const items = await tx.orderItem.findMany({
    where: { orderId, variantId: { not: null } },
    select: { variantId: true, quantity: true },
    // Checkout takes stock in this order too, so the two cannot deadlock.
    orderBy: { variantId: 'asc' },
  })
  for (const item of items) {
    await tx.productVariant.updateMany({
      where: { id: item.variantId as string },
      data: { stock: { increment: item.quantity } },
    })
  }
}

/** Tells everyone waiting on «خبرم کن» about what an order put back. */
export function announceRestock(orderIds: string[]) {
  if (orderIds.length === 0) return
  after(async () => {
    const items = await db.orderItem.findMany({
      where: { orderId: { in: orderIds }, variant: { stock: { gt: 0 } } },
      select: { variantId: true },
      distinct: ['variantId'],
    })
    for (const { variantId } of items) if (variantId) await notifyRestock(variantId)
  })
}
