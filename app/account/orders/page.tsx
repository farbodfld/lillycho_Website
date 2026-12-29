import Link from 'next/link'
import { requireUser } from '@/lib/auth/dal'
import { db } from '@/lib/db'
import { formatToman, toPersianDigits } from '@/lib/format'
import { statusLabelFa } from '@/lib/order-status'
import { ButtonLink } from '@/components/ui/Button'
import { cn } from '@/lib/cn'

export const dynamic = 'force-dynamic'

/** Statuses where the customer has something to do. */
const NEEDS_ACTION = new Set(['PENDING_PAYMENT'])

export default async function AccountOrders() {
  const user = await requireUser()

  const [orders, grants] = await Promise.all([
    db.order.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      include: { items: { select: { productNameFa: true, quantity: true } } },
    }),
    db.digitalGrant.findMany({
      where: { userId: user.id },
      orderBy: { grantedAt: 'desc' },
      include: { product: { select: { nameFa: true } } },
    }),
  ])

  return (
    <div className="space-y-14">
      {grants.length > 0 && (
        <section aria-labelledby="grants-heading">
          <h2 id="grants-heading" className="font-display text-xl text-strong">
            دوره‌های من
          </h2>
          <ul className="mt-6 space-y-3">
            {grants.map((grant) => (
              <li key={grant.id} className="rounded-2xl border border-edge p-5">
                <p className="text-base text-strong">{grant.product.nameFa}</p>
                {grant.note && <p className="mt-2 text-sm leading-loose text-body">{grant.note}</p>}
                <a
                  href={grant.accessUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex min-h-11 items-center text-sm text-brand underline underline-offset-4"
                >
                  ورود به دوره
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="orders-heading">
        <h2 id="orders-heading" className="font-display text-xl text-strong">
          سفارش‌ها
        </h2>

        {orders.length === 0 ? (
          <div className="mt-8 border-y border-line py-14 text-center">
            <p className="text-sm text-body">هنوز سفارشی ثبت نکردی.</p>
            <ButtonLink href="/category/crystals" className="mt-6">
              دیدن کریستال‌ها
            </ButtonLink>
          </div>
        ) : (
          <ul className="mt-6 space-y-3">
            {orders.map((order) => (
              <li key={order.id}>
                <Link
                  href={`/order/${order.orderNumber}`}
                  className="block rounded-2xl border border-line p-5 transition-colors hover:border-brand"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <span dir="ltr" className="text-sm text-strong">
                      {order.orderNumber}
                    </span>
                    <span
                      className={cn(
                        'text-2xs',
                        NEEDS_ACTION.has(order.status) ? 'text-brand' : 'text-body',
                      )}
                    >
                      {statusLabelFa(order.status)}
                      {NEEDS_ACTION.has(order.status) && ' — رسید رو آپلود کن'}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-body">
                    {order.items
                      .map((item) => `${item.productNameFa} × ${toPersianDigits(item.quantity)}`)
                      .join('، ')}
                  </p>
                  <p className="mt-2 flex flex-wrap justify-between gap-3 text-2xs text-soft">
                    <span>{toPersianDigits(order.createdAt.toLocaleDateString('fa-IR'))}</span>
                    <span className="text-sm text-brand">{formatToman(order.totalToman)}</span>
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
