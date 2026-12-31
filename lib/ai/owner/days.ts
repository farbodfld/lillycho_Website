import 'server-only'
import { toGregorian, toJalaali } from 'jalaali-js'
import { tehranDay } from '@/lib/counts'
import type { DayRange } from '@/lib/format'

/** Days, weeks and months as they are counted in Iran. A day is midnight UTC of its date. */

const DAY = 24 * 60 * 60 * 1000
export const addDays = (day: Date, days: number) => new Date(day.getTime() + days * DAY)
/** The moment a day begins in Tehran, three and a half hours ahead all year. */
export const startsAt = (day: Date) => new Date(day.getTime() - 3.5 * 60 * 60 * 1000)

const startOfMonth = (day: Date, back = 0) => {
  const { jy, jm } = toJalaali(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate())
  const month = jy * 12 + (jm - 1) - back
  const { gy, gm, gd } = toGregorian(Math.floor(month / 12), (month % 12) + 1, 1)
  return new Date(Date.UTC(gy, gm - 1, gd))
}

export type Period = 'today' | 'tomorrow' | 'this_week' | 'this_month' | 'last_month'

/** From the first day up to, but not including, the last. */
export function daysOf(period: Period, today = tehranDay()): { from: Date; to: Date } {
  switch (period) {
    case 'today':
      return { from: today, to: addDays(today, 1) }
    case 'tomorrow':
      return { from: addDays(today, 1), to: addDays(today, 2) }
    case 'this_week': {
      const from = addDays(today, -((today.getUTCDay() + 1) % 7))
      return { from, to: addDays(from, 7) }
    }
    case 'this_month':
      return { from: startOfMonth(today), to: addDays(today, 1) }
    case 'last_month':
      return { from: startOfMonth(today, 1), to: startOfMonth(today) }
  }
}

/** When an order without a day of its own should be ready: the shop's own rule, Fridays not counted. */
export function readyDay(order: { readyBy: Date | null; paidAt: Date | null; createdAt: Date }, days: DayRange): Date {
  if (order.readyBy) return order.readyBy
  let day = tehranDay(order.paidAt ?? order.createdAt)
  for (let left = days.max; left > 0; ) {
    day = addDays(day, 1)
    if (day.getUTCDay() !== 5) left--
  }
  return day
}

export const dayFa = (day: Date) =>
  new Intl.DateTimeFormat('fa-IR-u-ca-persian', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(day)
