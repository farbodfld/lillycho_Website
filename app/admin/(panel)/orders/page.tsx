import Link from 'next/link'
import { requireAdmin } from '@/lib/auth/dal'
import { ORDER_FILTERS, ordersWhere, PERIODS, type OrderQuery } from '@/lib/admin-orders'
import { db } from '@/lib/db'
import { formatNumber, formatTehran, formatToman } from '@/lib/format'
import { releaseExpiredOrders } from '@/lib/expiry'
import { hrefWith, pageOf } from '@/lib/paging'
import { isTestOrder } from '@/lib/shop/sales'
import { statusLabelFa } from '@/lib/order-status'
import { cn } from '@/lib/cn'
import { Pager } from '@/components/admin/Pager'
import { CONTROL } from '@/components/admin/styles'
import { Button } from '@/components/ui/Button'

export const dynamic = 'force-dynamic'

/** One tap to what usually needs doing. */
const QUICK = ['all', 'PAYMENT_REVIEW', 'PAID', 'attention']

export default async function AdminOrders({ searchParams }: { searchParams: Promise<OrderQuery> }) {
  await requireAdmin()
  const { status = 'all', q = '', days = '', page: asked } = await searchParams
  // The list must not show an order as waiting when its time is already up.
  await releaseExpiredOrders()

  const where = ordersWhere({ status, q, days })
  const total = await db.order.count({ where })
  const { page, pages, skip, take } = pageOf(asked, total)
  const orders = await db.order.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    skip,
    take,
    include: { items: { select: { productNameFa: true, quantity: true } }, payments: { select: { provider: true, status: true } } },
  })
  const hrefFor = (values: OrderQuery & { page?: string | number }) =>
    hrefWith('/admin/orders', { status: status === 'all' ? '' : status, q, days, ...values })

  return (
    <section aria-labelledby="orders-heading">
      <h2 id="orders-heading" className="font-display text-xl text-strong">
        سفارش‌ها
      </h2>

      <nav aria-label="فیلتر وضعیت" className="mt-4 flex flex-wrap gap-1.5">
        {QUICK.map((value) => (
          <Link
            key={value}
            href={hrefWith('/admin/orders', { status: value })}
            aria-current={status === value ? 'page' : undefined}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-line bg-surface px-3.5 text-sm text-body hover:text-strong aria-[current]:border-violet aria-[current]:bg-violet aria-[current]:text-white"
          >
            {value === 'all' ? 'همه' : value === 'PAYMENT_REVIEW' ? 'رسیدها' : ORDER_FILTERS.find((filter) => filter.value === value)!.labelFa}
          </Link>
        ))}
      </nav>

      <form className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-[2fr_1fr_1fr_auto]">
        <input
          type="search"
          name="q"
          defaultValue={q}
          aria-label="جستجوی سفارش"
          placeholder="شماره سفارش، اسم یا تلفن"
          className={`${CONTROL} max-lg:col-span-2`}
        />
        <select name="status" key={`s-${status}`} defaultValue={status} aria-label="وضعیت سفارش" className={CONTROL}>
          {ORDER_FILTERS.map((filter) => (
            <option key={filter.value} value={filter.value}>
              {filter.labelFa}
            </option>
          ))}
        </select>
        <select name="days" key={`d-${days}`} defaultValue={days} aria-label="زمان" className={CONTROL}>
          {PERIODS.map((period) => (
            <option key={period.value} value={period.value}>
              {period.labelFa}
            </option>
          ))}
        </select>
        <Button type="submit" variant="secondary" className="max-lg:col-span-2 lg:mt-1.5">
          نشون بده
        </Button>
      </form>

      <p className="mt-4 text-sm text-body">{formatNumber(total)} سفارش</p>

      {orders.length === 0 ? (
        <p className="mt-4 border-y border-line py-12 text-center text-sm text-body">سفارشی با این مشخصات نیست.</p>
      ) : (
        <ul className="mt-3 grid gap-3">
          {orders.map((order) => (
            <li key={order.id}>
              <Link
                href={`/admin/orders/${order.orderNumber}`}
                className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 rounded-2xl border border-line bg-surface p-4 text-sm hover:border-brand"
              >
                <span className="text-base font-bold text-strong">{order.customerName}</span>
                <span dir="ltr" className="font-bold text-brand">
                  {order.orderNumber}
                </span>
                <span className="col-span-2 truncate text-body">
                  {order.items.map((item) => `${formatNumber(item.quantity)}× ${item.productNameFa}`).join('، ')}
                </span>
                <span className="text-strong">{formatToman(order.totalToman)}</span>
                <span className="text-end text-soft">
                  {formatTehran(order.createdAt, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}
                </span>
                <span className={cn('col-span-2', order.status === 'PAYMENT_REVIEW' ? 'font-bold text-brand' : 'text-body')}>
                  {statusLabelFa(order.status)}
                  {isTestOrder(order.payments) && <span className="text-soft"> · آزمایشی</span>}
                  {order.attentionNote && <span className="font-bold text-danger"> · نیاز به پیگیری</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pager page={page} pages={pages} hrefFor={(next) => hrefFor({ page: String(next) })} />
    </section>
  )
}
