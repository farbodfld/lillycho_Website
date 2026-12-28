import 'server-only'
import { after } from 'next/server'
import type { Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { notifyOrderStatus } from '@/lib/notify'
import { announceRestock, moveOrder } from '@/lib/order-state'
import { settleOpenPayments } from '@/lib/payments'
import { revalidateStorefront } from '@/lib/revalidate'

/**
 * Cancels unpaid orders whose time is up, puts their stock back and refreshes
 * the pages that show it. Returns how many.
 *
 * No order that went to a gateway is cancelled before the gateway was asked.
 * Safe to run twice, or in two places at once, and from a page, an action or a
 * route. Orders with a receipt under review are not PENDING_PAYMENT, so they
 * are never touched.
 */
export async function releaseExpiredOrders(
  options: { variantIds?: string[]; orderIds?: string[]; take?: number } = {},
): Promise<number> {
  const expired: Prisma.OrderWhereInput = {
    status: 'PENDING_PAYMENT',
    expiresAt: { lte: new Date() },
  }
  const due = await db.order.findMany({
    where: {
      ...expired,
      ...(options.orderIds ? { id: { in: options.orderIds } } : {}),
      ...(options.variantIds
        ? { items: { some: { variantId: { in: options.variantIds } } } }
        : {}),
    },
    select: { id: true, status: true, couponId: true, items: { select: { productSlug: true } } },
    orderBy: { expiresAt: 'asc' },
    take: options.take ?? 50,
  })

  if (due.length === 0) return 0

  // Somebody may have paid and closed the page before coming back. Those become
  // PAID here, and those the gateway cannot answer about get more time; the
  // conditional update below then leaves both alone.
  await settleOpenPayments({ orderIds: due.map((order) => order.id), alsoFailed: true })

  const released: typeof due = []
  for (const order of due) {
    const moved = await db.$transaction(
      (tx) =>
        // Re-checked in the update: a retried payment may have bought more time.
        moveOrder(tx, order, 'CANCELLED', { only: expired, data: { expiredAt: new Date() } }),
      { timeout: 20_000, maxWait: 10_000 },
    )
    if (moved) released.push(order)
  }

  if (released.length) {
    announceRestock(released.map((order) => order.id))
    after(async () => {
      await revalidateStorefront(
        released.flatMap((order) => order.items.map((item) => item.productSlug)),
      )
      for (const order of released) await notifyOrderStatus(order.id)
    })
  }
  return released.length
}
