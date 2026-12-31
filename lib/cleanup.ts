import 'server-only'
import { AI } from '@/lib/ai/limits'
import { db } from '@/lib/db'

const DAY = 24 * 60 * 60 * 1000
const before = (days: number) => new Date(Date.now() - days * DAY)

/** The guest's cookie lives sixty days, so after that nobody can open the cart. */
const GUEST_CART_DAYS = 60
/** Messages hold names, numbers and order links; they are kept as long as useful. */
const MESSAGE_DAYS = 90
const ERROR_DAYS = 90

/** Rows nobody needs any more. */
export async function forgetOldRows() {
  const oldCart = before(GUEST_CART_DAYS)
  const oldTalk = { lt: before(AI.keepDays) }
  const [carts, messages] = await Promise.all([
    db.cart.deleteMany({
      where: {
        userId: null,
        updatedAt: { lt: oldCart },
        items: { none: { createdAt: { gte: oldCart } } },
      },
    }),
    db.message.deleteMany({ where: { createdAt: { lt: before(MESSAGE_DAYS) } } }),
    // The owner's conversation goes on for ever, so its messages age one by one.
    db.aiMessage.deleteMany({ where: { createdAt: oldTalk } }),
    db.aiConversation.deleteMany({ where: { updatedAt: oldTalk } }),
    db.aiProposal.deleteMany({ where: { createdAt: oldTalk } }),
    db.errorLog.deleteMany({ where: { lastAt: { lt: before(ERROR_DAYS) } } }),
    db.actionLimit.deleteMany({ where: { resetAt: { lt: new Date() } } }),
    // Expired sign-ins hold an IP address, and expired codes a phone number.
    db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
    db.verification.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
    db.rateLimit.deleteMany({ where: { lastRequest: { lt: before(1).getTime() } } }),
  ])
  return { carts: carts.count, messages: messages.count }
}
