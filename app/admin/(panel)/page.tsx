import Link from 'next/link'
import { requireAdmin } from '@/lib/auth/dal'
import { db } from '@/lib/db'
import { formatNumber, formatToman } from '@/lib/format'
import { salesTotals } from '@/lib/shop/sales'

/** The dashboard reads live counts, so it must never be cached. */
export const dynamic = 'force-dynamic'

export default async function AdminDashboard() {
  await requireAdmin()

  const [products, activeProducts, outOfStock, orders, pendingReview, customOrders, sales, attention] =
    await Promise.all([
      db.product.count(),
      db.product.count({ where: { isActive: true } }),
      db.productVariant.count({ where: { stock: { lte: 0 }, isActive: true } }),
      db.order.count(),
      db.order.count({ where: { status: 'PAYMENT_REVIEW' } }),
      db.customOrderRequest.count({ where: { status: 'NEW' } }),
      salesTotals(),
      db.order.count({ where: { attentionNote: { not: null } } }),
    ])

  const cards = [
    { labelFa: 'محصول فعال', value: `${formatNumber(activeProducts)} از ${formatNumber(products)}`, href: '/admin/products' },
    { labelFa: 'واریانت ناموجود', value: formatNumber(outOfStock), href: '/admin/products' },
    { labelFa: 'سفارش', value: formatNumber(orders), href: '/admin/orders' },
    { labelFa: 'سفارش نیازمند پیگیری', value: formatNumber(attention), href: '/admin/orders?status=attention', urgent: attention > 0 },
    { labelFa: 'رسید در انتظار بررسی', value: formatNumber(pendingReview), href: '/admin/orders?status=PAYMENT_REVIEW', urgent: pendingReview > 0 },
    { labelFa: 'سفارش اختصاصی جدید', value: formatNumber(customOrders), href: '/admin/custom-orders', urgent: customOrders > 0 },
    {
      labelFa: 'فروش تأییدشده',
      value: formatToman(sales.real),
      noteFa: sales.test > 0 ? `آزمایشی: ${formatToman(sales.test)}` : undefined,
      href: '/admin/orders',
    },
  ]

  return (
    <section aria-labelledby="dashboard-heading">
      <h2 id="dashboard-heading" className="sr-only">
        داشبورد
      </h2>

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => (
          <li key={card.labelFa}>
            <Link
              href={card.href}
              className={`block rounded-2xl border p-5 transition-colors ${
                card.urgent ? 'border-edge hover:border-brand' : 'border-line hover:border-brand'
              }`}
            >
              <p className="text-2xs text-soft">{card.labelFa}</p>
              <p className={`font-display mt-2 text-2xl ${card.urgent ? 'text-brand' : 'text-strong'}`}>
                {card.value}
              </p>
              {card.noteFa && <p className="mt-1 text-2xs text-soft">{card.noteFa}</p>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
