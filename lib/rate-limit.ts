import 'server-only'
import { createHmac } from 'node:crypto'
import { db } from '@/lib/db'

/**
 * Rate limits, counted in Postgres.
 *
 * Not in memory: on serverless every instance has its own, so a limit there is
 * no limit. The tight number is always on the phone, cart or order. The one on
 * the IP is only a ceiling for scripts — thousands of customers of an Iranian
 * mobile operator can share one address, and they must not block each other.
 *
 * Fixed one-hour windows: one row per subject per window, one query per check.
 */
const HOUR = 60 * 60 * 1000

const PER_HOUR = {
  'checkout.phone': 10,
  'checkout.cart': 20,
  'checkout.ip': 300,
  // Wrong codes only; a buyer re-pricing a valid one is never counted.
  'coupon.cart': 15,
  'coupon.ip': 300,
  'custom-order.phone': 5,
  'custom-order.ip': 100,
  'stock-alert.contact': 20,
  'stock-alert.ip': 200,
  'receipt.order': 10,
  'receipt.ip': 200,
  'payment-retry.order': 10,
  // Call before sending a code by SMS.
  'sms.phone': 5,
  'sms.ip': 200,
} as const

export type Limit = keyof typeof PER_HOUR
type Subjects = Partial<Record<Limit, string>>

/** Hashed, because the subject is somebody's phone number or address. */
function keyFor(limit: Limit, subject: string, now: number) {
  const hash = createHmac('sha256', process.env.BETTER_AUTH_SECRET ?? '')
    .update(subject)
    .digest('hex')
    .slice(0, 32)
  return `${limit}:${hash}:${Math.floor(now / HOUR)}`
}

/** Counts one attempt for each subject. False when any of them is over. */
export async function allow(subjects: Subjects): Promise<boolean> {
  const now = Date.now()
  const counted = await Promise.all(
    (Object.entries(subjects) as [Limit, string][]).map(async ([limit, subject]) => {
      const key = keyFor(limit, subject, now)
      const row = await db.actionLimit.upsert({
        where: { key },
        update: { count: { increment: 1 } },
        create: { key, count: 1, resetAt: new Date(now + HOUR) },
      })
      return row.count <= PER_HOUR[limit]
    }),
  )
  return counted.every(Boolean)
}

/** Whether a subject has used up its attempts, without counting this one. */
export async function isOver(subjects: Subjects): Promise<boolean> {
  const now = Date.now()
  const limits = new Map(
    (Object.entries(subjects) as [Limit, string][]).map(([limit, subject]) => [
      keyFor(limit, subject, now),
      PER_HOUR[limit],
    ]),
  )
  const rows = await db.actionLimit.findMany({ where: { key: { in: [...limits.keys()] } } })
  return rows.some((row) => row.count >= (limits.get(row.key) ?? Infinity))
}

export const forgetOldLimits = () =>
  db.actionLimit.deleteMany({ where: { resetAt: { lt: new Date() } } })
