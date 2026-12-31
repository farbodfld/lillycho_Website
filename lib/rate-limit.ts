import 'server-only'
import { createHmac } from 'node:crypto'
import { Prisma } from '@prisma/client'
import { AI } from '@/lib/ai/limits'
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
  // Messages to the AI. What the whole shop may use is counted by `takeOne`.
  'ai.visitor': AI.visitorPerHour,
  'ai.ip': AI.ipPerHour,
  'ai.staff': AI.staffPerHour,
} as const
const PER_DAY = { 'sms.phone.day': 10, 'recover.username.day': 10, 'ai.visitor.day': AI.visitorPerDay } as const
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

const MINUTE = 60 * 1000
/** Days are Tehran's, three and a half hours ahead all year. */
const TEHRAN = 3.5 * HOUR
const WINDOWS = { minute: { ms: MINUTE, shift: 0 }, day: { ms: DAY, shift: TEHRAN } } as const
type Window = keyof typeof WINDOWS

function sharedKey(name: string, window: Window, now: number) {
  const { ms, shift } = WINDOWS[window]
  const index = Math.floor((now + shift) / ms)
  return { key: `${name}:${window}:${index}`, resetAt: new Date((index + 1) * ms - shift) }
}

/**
 * Takes one from a counter the whole shop shares, unless `max` are gone. A
 * refusal is not counted, so the number is what was really used.
 */
export async function takeOne(name: string, window: Window, max: number): Promise<boolean> {
  const { key, resetAt } = sharedKey(name, window, Date.now())
  const add = async () => {
    const { count } = await db.actionLimit.updateMany({ where: { key, count: { lt: max } }, data: { count: { increment: 1 } } })
    return count === 1
  }
  if (await add()) return true
  const { count } = await db.actionLimit.createMany({ data: { key, count: 1, resetAt }, skipDuplicates: true })
  // Not created: it was full, or somebody else made it a moment ago.
  return count === 1 || add()
}

export async function usedOf(name: string, window: Window): Promise<number> {
  const row = await db.actionLimit.findUnique({ where: { key: sharedKey(name, window, Date.now()).key } })
  return row?.count ?? 0
}

/** Closes something for everybody until a moment, and says until when it is closed. */
export async function closeFor(name: string, ms: number) {
  const resetAt = new Date(Date.now() + ms)
  await db.actionLimit.upsert({ where: { key: name }, update: { resetAt }, create: { key: name, count: 1, resetAt } })
}
export async function closedUntil(name: string): Promise<Date | null> {
  const row = await db.actionLimit.findUnique({ where: { key: name } })
  return row && row.resetAt > new Date() ? row.resetAt : null
}
export const reopen = (name: string) => db.actionLimit.deleteMany({ where: { key: name } })
