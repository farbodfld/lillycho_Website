import 'server-only'
import { timingSafeEqual } from 'node:crypto'

/**
 * Who may open an order.
 *
 * Its owner, or whoever holds its secret link. The order number is quoted over
 * the phone and written on parcels, so knowing it opens nothing.
 */
export function mayOpenOrder(
  order: { userId: string | null; accessToken: string },
  visitor: { userId?: string | null; key?: string | null },
): boolean {
  if (order.userId && order.userId === visitor.userId) return true
  const given = Buffer.from(visitor.key ?? '')
  const expected = Buffer.from(order.accessToken)
  return given.length === expected.length && timingSafeEqual(given, expected)
}

export function orderPath(
  order: { orderNumber: string; accessToken: string },
  payment?: 'not-started' | 'failed' | 'unverified',
) {
  const query = new URLSearchParams({ key: order.accessToken, ...(payment ? { payment } : {}) })
  return `/order/${order.orderNumber}?${query}`
}
