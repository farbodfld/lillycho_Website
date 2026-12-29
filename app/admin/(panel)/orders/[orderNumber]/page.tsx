import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireAdmin } from '@/lib/auth/dal'
import { db } from '@/lib/db'
import { formatToman, toPersianDigits } from '@/lib/format'
import { statusLabelFa } from '@/lib/order-status'
import { releaseExpiredOrders } from '@/lib/expiry'
import { isTestOrder } from '@/lib/shop/sales'
import { isGateway } from '@/lib/payment'
import { allowedNextStatuses } from '@/lib/order-state'
import { settleOpenPayments } from '@/lib/payments'
import { AttentionNote } from '@/components/admin/AttentionNote'
import { PaymentReview } from '@/components/admin/PaymentReview'
import { StatusControl } from '@/components/admin/StatusControl'
import { DigitalGrantForm } from '@/components/admin/DigitalGrantForm'

export const dynamic = 'force-dynamic'

export default async function AdminOrderDetail({
  params,
}: {
  params: Promise<{ orderNumber: string }>
}) {
  await requireAdmin()
  const { orderNumber } = await params

  // Settle what time or the gateway has decided since, then show the result.
  const found = await db.order.findUnique({ where: { orderNumber }, select: { id: true } })
  if (!found) notFound()
  await settleOpenPayments({ orderIds: [found.id] })
  await releaseExpiredOrders()

  const order = await db.order.findUnique({
    where: { orderNumber },
    include: {
      items: true,
      payments: { orderBy: { createdAt: 'desc' }, include: { reviewer: true } },
      grants: true,
      user: true,
    },
  })
  if (!order) notFound()

  const nextStatuses = [...allowedNextStatuses(order.status)]
  // The newest first: a refused receipt keeps its own row.
  const transfers = order.payments.filter((payment) => payment.provider === 'CARD_TO_CARD')
  const receipt = transfers[0]
  const gateway = order.payments.filter((payment) => isGateway(payment.provider))
  const address = order.addressSnapshot as Record<string, string> | null

  /*
    Only digital lines still waiting on an access link. Order items carry a slug
    snapshot while grants key on the product id, so the ids are looked up rather
    than assumed.
  */
  const digitalItems = order.items.filter((item) => item.isDigital)
  const digitalProducts = digitalItems.length
    ? await db.product.findMany({
        where: { slug: { in: digitalItems.map((item) => item.productSlug) } },
        select: { id: true, slug: true, nameFa: true },
      })
    : []
  const pendingDigital = digitalProducts.filter(
    (product) => !order.grants.some((grant) => grant.productId === product.id),
  )

  return (
    <section aria-labelledby="order-heading">
      <Link href="/admin/orders" className="inline-flex min-h-11 items-center text-sm text-body underline underline-offset-4">
        → همه‌ی سفارش‌ها
      </Link>

      <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 id="order-heading" className="font-display text-2xl text-strong" dir="ltr">
          {order.orderNumber}
        </h2>
        <p className="text-sm text-brand">{statusLabelFa(order.status)}</p>
      </div>

      {isTestOrder(order.payments) && (
        <p className="mt-4 border-s-2 border-edge ps-4 text-sm text-body">
          سفارش آزمایشی: از درگاه آزمایشی رد شده و پول واقعی پشتش نیست.
        </p>
      )}

      {order.attentionNote && <AttentionNote orderId={order.id} note={order.attentionNote} />}

      <div className="mt-6 grid gap-10 lg:grid-cols-[1fr_0.8fr]">
        <div className="space-y-10">
          {gateway.length > 0 && (
            <section aria-labelledby="gateway-heading" className="rounded-2xl border border-line p-5">
              <h3 id="gateway-heading" className="font-display text-lg text-strong">
                پرداخت آنلاین
              </h3>
              <ul className="mt-3 space-y-2 text-sm text-body">
                {gateway.map((payment) => (
                  <li key={payment.id}>
                    {formatToman(payment.amountToman)} — {gatewayLabel(payment)}
                    {payment.refId && ` (کد پیگیری: ${payment.refId})`}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {receipt && (
            <PaymentReview
              key={receipt.id}
              paymentId={receipt.id}
              status={receipt.status}
              receipt={receipt.receiptUrl ? { href: `/api/receipts/${receipt.id}`, isPicture: !receipt.receiptUrl.endsWith('.pdf') } : null}
              receiptNote={receipt.receiptNote}
              rejectionReason={receipt.rejectionReason}
              amountToman={receipt.amountToman}
              reviewerName={receipt.reviewer?.name ?? null}
              earlier={transfers.slice(1).map((payment) => ({
                id: payment.id,
                href: payment.receiptUrl && `/api/receipts/${payment.id}`,
                reason: payment.rejectionReason,
              }))}
            />
          )}

          <section aria-labelledby="items-heading">
            <h3 id="items-heading" className="font-display text-lg text-strong">
              اقلام
            </h3>
            <ul className="mt-4 divide-y divide-line border-y border-line">
              {order.items.map((item) => {
                const options = (item.optionsSnapshot ?? {}) as Record<string, string>
                return (
                  <li key={item.id} className="flex justify-between gap-4 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="text-strong">{item.productNameFa}</p>
                      {Object.keys(options).length > 0 && (
                        <p className="mt-1 text-2xs text-soft">
                          {Object.entries(options)
                            .map(([label, value]) => `${label}: ${value}`)
                            .join('، ')}
                        </p>
                      )}
                      <p className="mt-1 text-2xs text-soft">
                        {toPersianDigits(item.quantity)} × {formatToman(item.unitPriceToman)}
                        {item.isDigital ? ' — محصول دیجیتال' : ''}
                      </p>
                    </div>
                    <p className="shrink-0 text-brand">{formatToman(item.lineTotalToman)}</p>
                  </li>
                )
              })}
            </ul>

            <dl className="mt-4 space-y-1.5 text-sm">
              <Row label="جمع محصولات" value={formatToman(order.subtotalToman)} />
              {order.discountToman > 0 && (
                <Row
                  label={`تخفیف${order.couponCode ? ` (${order.couponCode})` : ''}`}
                  value={`− ${formatToman(order.discountToman)}`}
                />
              )}
              {order.shippingMethodNameFa && (
                <Row
                  label={`ارسال (${order.shippingMethodNameFa})`}
                  value={order.shippingToman > 0 ? formatToman(order.shippingToman) : 'در هماهنگی'}
                />
              )}
              {order.giftNoteFa && (
                <Row label="کارت هدیه" value={order.giftCardToman > 0 ? formatToman(order.giftCardToman) : 'رایگان'} />
              )}
              <div className="flex justify-between gap-4 border-t border-line pt-2">
                <dt className="text-body">مبلغ کل</dt>
                <dd className="font-display text-lg text-brand">{formatToman(order.totalToman)}</dd>
              </div>
            </dl>
          </section>

          {pendingDigital.length > 0 && order.status === 'PAID' && (
            <DigitalGrantForm
              orderId={order.id}
              products={pendingDigital.map((product) => ({
                id: product.id,
                nameFa: product.nameFa,
              }))}
            />
          )}

          {order.grants.length > 0 && (
            <section aria-labelledby="grants-heading">
              <h3 id="grants-heading" className="font-display text-lg text-strong">
                دسترسی‌های ثبت‌شده
              </h3>
              <ul className="mt-3 space-y-2 text-sm">
                {order.grants.map((grant) => (
                  <li key={grant.id} className="text-body">
                    <a
                      href={grant.accessUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-brand underline underline-offset-4"
                      dir="ltr"
                    >
                      {grant.accessUrl}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="space-y-8 lg:border-s lg:border-line lg:ps-8">
          <StatusControl
            orderId={order.id}
            current={order.status}
            next={nextStatuses}
            trackingCode={order.trackingCode}
          />

          <section aria-labelledby="customer-heading">
            <h3 id="customer-heading" className="font-display text-lg text-strong">
              مشتری
            </h3>
            <dl className="mt-3 space-y-1.5 text-sm">
              <Row label="نام" value={order.customerName} />
              <Row
                label="تلفن"
                value={
                  <a href={`tel:${order.customerPhone}`} dir="ltr" className="inline-flex min-h-11 items-center text-brand underline underline-offset-4">
                    {order.customerPhone}
                  </a>
                }
              />
              {order.customerEmail && <Row label="ایمیل" value={order.customerEmail} />}
              <Row label="حساب" value={order.user ? 'دارد' : 'مهمان'} />
            </dl>
          </section>

          {address?.line1 && (
            <section aria-labelledby="addr-heading">
              <h3 id="addr-heading" className="font-display text-lg text-strong">
                آدرس
              </h3>
              <p className="mt-3 text-sm leading-loose text-body">
                {address.province}، {address.city}
                <br />
                {address.line1}
                {address.postalCode ? (
                  <>
                    <br />
                    کد پستی: {address.postalCode}
                  </>
                ) : null}
              </p>
            </section>
          )}

          {order.giftNoteFa && (
            <section aria-labelledby="gift-heading" className="rounded-2xl border-[1.5px] border-brand p-4">
              <h3 id="gift-heading" className="font-display text-lg text-strong">
                هدیه‌ست: متن کارت
              </h3>
              <p className="mt-2 text-sm leading-loose whitespace-pre-line text-strong">{order.giftNoteFa}</p>
            </section>
          )}

          {order.noteFa && (
            <section aria-labelledby="note-heading">
              <h3 id="note-heading" className="font-display text-lg text-strong">
                یادداشت مشتری
              </h3>
              <p className="mt-3 text-sm leading-loose text-body">{order.noteFa}</p>
            </section>
          )}
        </aside>
      </div>
    </section>
  )
}

function gatewayLabel(payment: { status: string; unverifiedSince: Date | null }) {
  if (payment.status === 'APPROVED') return 'پرداخت شد'
  if (payment.status === 'FAILED') return 'ناموفق'
  return payment.unverifiedSince
    ? 'مشتری می‌گه پرداخت کرده، ولی بانک هنوز جواب نداده'
    : 'شروع شده، پرداخت نشده'
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-soft">{label}</dt>
      <dd className="text-body">{value}</dd>
    </div>
  )
}
