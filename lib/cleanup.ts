import 'server-only'
import { db } from '@/lib/db'

const DAY = 24 * 60 * 60 * 1000
const before = (days: number) => new Date(Date.now() - days * DAY)

/** The guest's cookie lives sixty days, so after that nobody can open the cart. */
const GUEST_CART_DAYS = 60
/** Messages hold names, numbers and order links; they are kept as long as useful. */
const MESSAGE_DAYS = 90

/** Rows nobody needs any more. */
export async function forgetOldRows() {
  const oldCart = before(GUEST_CART_DAYS)
  const [carts, messages] = await Promise.all([
    db.cart.deleteMany({
      where: {
        userId: null,
        updatedAt: { lt: oldCart },
        items: { none: { createdAt: { gte: oldCart } } },
      },
    }),
    db.message.deleteMany({ where: { createdAt: { lt: before(MESSAGE_DAYS) } } }),
    db.actionLimit.deleteMany({ where: { resetAt: { lt: new Date() } } }),
  ])
  return { carts: carts.count, messages: messages.count }
}
