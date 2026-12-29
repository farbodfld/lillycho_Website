import 'server-only'
import type { OrderStatus, Prisma } from '@prisma/client'
import { toLatinDigits } from '@/lib/format'

/** Which orders the panel's list shows, from what its address says. */

export const ORDER_FILTERS: { value: string; labelFa: string }[] = [
  { value: 'all', labelFa: 'همه‌ی وضعیت‌ها' },
  { value: 'attention', labelFa: 'نیاز به پیگیری' },
  { value: 'PAYMENT_REVIEW', labelFa: 'در انتظار بررسی رسید' },
  { value: 'PENDING_PAYMENT', labelFa: 'در انتظار پرداخت' },
  { value: 'PAID', labelFa: 'پرداخت‌شده' },
  { value: 'PREPARING', labelFa: 'در حال آماده‌سازی' },
  { value: 'SHIPPED', labelFa: 'ارسال‌شده' },
  { value: 'DELIVERED', labelFa: 'تحویل‌شده' },
  { value: 'CANCELLED', labelFa: 'لغوشده' },
  { value: 'REFUNDED', labelFa: 'عودت‌شده' },
]

export const PERIODS = [
  { value: '', labelFa: 'همه‌ی زمان‌ها' },
  { value: '1', labelFa: '۲۴ ساعت اخیر' },
  { value: '7', labelFa: '۷ روز اخیر' },
  { value: '30', labelFa: '۳۰ روز اخیر' },
]

export interface OrderQuery {
  status?: string
  q?: string
  days?: string
  page?: string
}

const DAY = 24 * 60 * 60 * 1000

export function ordersWhere({ status, q, days }: OrderQuery): Prisma.OrderWhereInput {
  const where: Prisma.OrderWhereInput = {}
  // Only values from the list reach the database; anything else means all.
  if (status === 'attention') where.attentionNote = { not: null }
  else if (status !== 'all' && ORDER_FILTERS.some((filter) => filter.value === status)) where.status = status as OrderStatus

  if (days && PERIODS.some((period) => period.value === days)) {
    where.createdAt = { gte: new Date(Date.now() - Number(days) * DAY) }
  }

  const text = toLatinDigits(q ?? '').trim().slice(0, 80)
  if (text) {
    // A phone number is typed with spaces, or as +98.
    const digits = text.replace(/\D/g, '').replace(/^(00)?98/, '0')
    where.OR = [
      { orderNumber: { contains: text.toUpperCase() } },
      { customerName: { contains: text, mode: 'insensitive' } },
      ...(digits.length >= 4 ? [{ customerPhone: { contains: digits } }] : []),
    ]
  }
  return where
}
