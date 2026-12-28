import 'server-only'
import { db } from '@/lib/db'

/**
 * Orders placed as a guest become visible in the account of the person who
 * placed them.
 *
 * Only through something they proved is theirs: an email Google verified, or a
 * phone number they confirmed with a code. The contact number in the profile is
 * just typed in, so it opens nothing.
 */
export async function attachGuestOrders(userId: string) {
  const user = await db.user.findUnique({ where: { id: userId } })
  if (!user || user.role !== 'user') return
  const proven = [
    ...(user.emailVerified
      ? [{ customerEmail: { equals: user.email, mode: 'insensitive' as const } }]
      : []),
    ...(user.phoneNumberVerified && user.phoneNumber ? [{ customerPhone: user.phoneNumber }] : []),
  ]
  if (proven.length === 0) return
  await db.order.updateMany({ where: { userId: null, OR: proven }, data: { userId: user.id } })
}
