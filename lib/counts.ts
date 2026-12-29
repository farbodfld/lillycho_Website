import 'server-only'
import { db } from '@/lib/db'
import { logError } from '@/lib/log'

/**
 * Simple counts of our own: how often a product was looked at, put in a cart,
 * and how often somebody reached the checkout. Only a number per day; paid
 * orders are counted from the orders themselves.
 */
export type CountedEvent = 'product.view' | 'cart.add' | 'checkout.start'

/** The date in Tehran, as the database keeps it. */
export const tehranDay = (at = new Date()) =>
  new Date(`${new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' }).format(at)}T00:00:00Z`)

/** Never fails what it counts. */
export async function countEvent(event: CountedEvent, slug = '') {
  const day = tehranDay()
  try {
    await db.dailyCount.upsert({
      where: { day_event_slug: { day, event, slug } },
      update: { count: { increment: 1 } },
      create: { day, event, slug },
    })
  } catch (cause) {
    await logError('counts', cause)
  }
}

const DAY = 24 * 60 * 60 * 1000
/** Midnight in Tehran, which is three and a half hours ahead all year. */
const startOf = (day: Date) => new Date(day.getTime() - 3.5 * 60 * 60 * 1000)

export async function readCounts(days: number) {
  const from = new Date(tehranDay().getTime() - (days - 1) * DAY)
  const [totals, products, paid] = await Promise.all([
    db.dailyCount.groupBy({ by: ['event'], where: { day: { gte: from } }, _sum: { count: true } }),
    db.dailyCount.groupBy({ by: ['slug', 'event'], where: { day: { gte: from }, slug: { not: '' } }, _sum: { count: true } }),
    db.order.count({ where: { paidAt: { gte: startOf(from) } } }),
  ])
  const total = (event: CountedEvent) => totals.find((row) => row.event === event)?._sum.count ?? 0
  const bySlug = new Map<string, { views: number; adds: number }>()
  for (const { slug, event, _sum } of products) {
    const row = bySlug.get(slug) ?? { views: 0, adds: 0 }
    row[event === 'product.view' ? 'views' : 'adds'] += _sum.count ?? 0
    bySlug.set(slug, row)
  }
  return {
    views: total('product.view'),
    adds: total('cart.add'),
    checkouts: total('checkout.start'),
    paid,
    products: [...bySlug].map(([slug, row]) => ({ slug, ...row })).sort((a, b) => b.views - a.views || b.adds - a.adds).slice(0, 10),
  }
}
