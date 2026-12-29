import Link from 'next/link'
import type { OrderStatus } from '@prisma/client'
import { requireAdmin } from '@/lib/auth/dal'
import { db } from '@/lib/db'
import { formatToman, toPersianDigits } from '@/lib/format'
import { releaseExpiredOrders } from '@/lib/expiry'
import { isTestOrder } from '@/lib/shop/sales'
import { statusLabelFa } from '@/lib/order-status'
import { cn } from '@/lib/cn'

export const dynamic = 'force-dynamic'

const FILTERS: { value: string; labelFa: string }[] = [
  { value: 'all', labelFa: 'همه' },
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

/** Not a status: orders with something a person has to sort out. */
const ATTENTION = 'attention'

export default async function AdminOrders({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>
}) {
  await requireAdmin()
  const { status } = await searchParams
  // The list must not show an order as waiting when its time is already up.
  await releaseExpiredOrders()
  // Only values from the filter list reach Prisma; anything else means «همه».
  const active =
    status && status !== 'all' && status !== ATTENTION && FILTERS.some((f) => f.value === status)
      ? (status as OrderStatus)
      : undefined

  const orders = await db.order.findMany({
    where: active
      ? { status: active }
      : status === ATTENTION
        ? { attentionNote: { not: null } }
        : undefined,
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: { items: { select: { id: true } }, payments: { select: { provider: true, status: true } } },
  })

  return (
    <section aria-labelledby="orders-heading">
      <h2 id="orders-heading" className="font-display text-xl text-strong">
        سفارش‌ها
      </h2>

      <nav aria-label="فیلتر وضعیت" className="mt-5 flex flex-wrap gap-1">
        {FILTERS.map((filter) => {
          const current = (status ?? 'all') === filter.value
          return (
            <Link
              key={filter.value}
              href={`/admin/orders?status=${filter.value}`}
              aria-current={current ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-11 min-w-11 items-center rounded-full border px-3 text-2xs transition-colors',
                current ? 'border-brand text-brand' : 'border-line text-body hover:text-strong',
              )}
            >
              {filter.labelFa}
            </Link>
          )
        })}
      </nav>

      {orders.length === 0 ? (
        <p className="mt-12 border-y border-line py-16 text-center text-sm text-body">
          هنوز سفارشی با این وضعیت نیست.
        </p>
      ) : (
        <div className="mt-8 overflow-x-auto">
          <table className="w-full min-w-[640px] text-start text-sm">
            <thead>
              <tr className="border-b border-line text-2xs text-soft">
                <th scope="col" className="pb-3 text-start font-normal">شماره</th>
                <th scope="col" className="pb-3 text-start font-normal">مشتری</th>
                <th scope="col" className="pb-3 text-start font-normal">اقلام</th>
                <th scope="col" className="pb-3 text-start font-normal">مبلغ</th>
                <th scope="col" className="pb-3 text-start font-normal">وضعیت</th>
                <th scope="col" className="pb-3 text-start font-normal">تاریخ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {orders.map((order) => (
                <tr key={order.id}>
                  <td className="py-3">
                    <Link
                      href={`/admin/orders/${order.orderNumber}`}
                      className="inline-flex min-h-11 min-w-11 items-center text-brand underline underline-offset-4"
                      dir="ltr"
                    >
                      {order.orderNumber}
                    </Link>
                  </td>
                  <td className="py-3 text-body">
                    {order.customerName}
                    <span className="block text-2xs text-soft">{order.customerPhone}</span>
                  </td>
                  <td className="py-3 text-body">{toPersianDigits(order.items.length)}</td>
                  <td className="py-3 text-brand">{formatToman(order.totalToman)}</td>
                  <td className="py-3">
                    <span
                      className={cn(
                        'text-2xs',
                        order.status === 'PAYMENT_REVIEW' ? 'text-brand' : 'text-body',
                      )}
                    >
                      {statusLabelFa(order.status)}
                    </span>
                    {isTestOrder(order.payments) && (
                      <span className="block text-2xs text-soft">آزمایشی</span>
                    )}
                    {order.attentionNote && (
                      <span className="block text-2xs text-danger">نیاز به پیگیری</span>
                    )}
                  </td>
                  <td className="py-3 text-2xs text-soft">
                    {toPersianDigits(order.createdAt.toLocaleDateString('fa-IR'))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
