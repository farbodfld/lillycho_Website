import 'server-only'
import { createHmac } from 'node:crypto'
import { Prisma } from '@prisma/client'
import { db } from '@/lib/db'

/**
 * Rate limits, counted in Postgres.
 *
 * Not in memory: on serverless every instance has its own, so a limit there is
 * no limit. The tight number is always on the phone, cart or order. The one on
 * the IP is only a ceiling for scripts — thousands of customers of an Iranian
 * mobile operator can share one address, and they must not block each other.
 *
 * Fixed windows of an hour or a day: one row per subject per window, one query per check.
 */
const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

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
  // New passwords for an owner, in the demo.
  'recover.username': 5,
  'recover.ip': 10,
  // Codes sent by SMS, and codes typed in. One code also allows only five tries.
  'sms.phone': 5,
  'sms.ip': 200,
  'sms.try.ip': 300,
  // Looks at a product. Past this, more of them are simply not counted.
  'count.ip': 2000,
} as const
const PER_DAY = { 'sms.phone.day': 10, 'recover.username.day': 10 } as const
const MAX = { ...PER_HOUR, ...PER_DAY }

export type Limit = keyof typeof MAX
const windowOf = (limit: Limit) => (limit in PER_DAY ? DAY : HOUR)
type Subjects = Partial<Record<Limit, string>>

/** Hashed, because the subject is somebody's phone number or address. */
const hashOf = (subject: string) =>
  createHmac('sha256', process.env.BETTER_AUTH_SECRET ?? '').update(subject).digest('hex').slice(0, 32)

const keyFor = (limit: Limit, subject: string, now: number) =>
  `${limit}:${hashOf(subject)}:${Math.floor(now / windowOf(limit))}`

/** Counts one attempt for each subject. False when any of them is over. */
export async function allow(subjects: Subjects): Promise<boolean> {
  const now = Date.now()
  const counted = await Promise.all(
    (Object.entries(subjects) as [Limit, string][]).map(async ([limit, subject]) => {
      const key = keyFor(limit, subject, now)
      const row = await db.actionLimit.upsert({
        where: { key },
        update: { count: { increment: 1 } },
        create: { key, count: 1, resetAt: new Date(now + windowOf(limit)) },
      })
      return row.count <= MAX[limit]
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
      MAX[limit],
    ]),
  )
  const rows = await db.actionLimit.findMany({ where: { key: { in: [...limits.keys()] } } })
  return rows.some((row) => row.count >= (limits.get(row.key) ?? Infinity))
}

/**
 * Lets one through and then nobody for `seconds`. Returns 0 when it is allowed,
 * otherwise how long is left. Two at the same moment cannot both get 0.
 */
export async function secondsToWait(name: string, subject: string, seconds: number): Promise<number> {
  const key = `${name}:${hashOf(subject)}`
  const now = new Date()
  const resetAt = new Date(now.getTime() + seconds * 1000)
  const { count } = await db.actionLimit.updateMany({
    where: { key, resetAt: { lte: now } },
    data: { resetAt },
  })
  if (count > 0) return 0
  try {
    await db.actionLimit.create({ data: { key, count: 1, resetAt } })
    return 0
  } catch (cause) {
    if (!(cause instanceof Prisma.PrismaClientKnownRequestError && cause.code === 'P2002')) throw cause
    const row = await db.actionLimit.findUnique({ where: { key } })
    return row ? Math.max(1, Math.ceil((row.resetAt.getTime() - now.getTime()) / 1000)) : 0
  }
}
