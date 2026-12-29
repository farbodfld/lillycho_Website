import 'server-only'
import type { OrderStatus, PaymentProvider, PaymentStatus, Prisma } from '@prisma/client'
import { db } from '@/lib/db'

const SOLD: OrderStatus[] = ['PAID', 'PREPARING', 'SHIPPED', 'DELIVERED']

interface Paid {
  provider: PaymentProvider
  status: PaymentStatus
}

/**
 * Whether an order is only a test. The payment that was approved decides: after
 * a failed try at the mock gateway, an approved card transfer is real money.
 */
export const isTestOrder = (payments: Paid[]) =>
  payments.some((payment) => payment.provider === 'MOCK') &&
  !payments.some((payment) => payment.provider !== 'MOCK' && payment.status === 'APPROVED')

/** Confirmed sales in تومان among these orders, or all; those paid at the mock gateway kept apart. */
export async function salesTotals(among: Prisma.OrderWhereInput = {}) {
  const sum = async (test: boolean) => {
    const approvedTest = {
      payments: { some: { provider: 'MOCK', status: 'APPROVED' } },
      NOT: { payments: { some: { provider: { not: 'MOCK' }, status: 'APPROVED' } } },
    } as const
    const { _sum } = await db.order.aggregate({
      _sum: { totalToman: true },
      where: { status: { in: SOLD }, AND: [among, test ? approvedTest : { NOT: approvedTest }] },
    })
    return _sum.totalToman ?? 0
  }
  const [real, test] = await Promise.all([sum(false), sum(true)])
  return { real, test }
}
