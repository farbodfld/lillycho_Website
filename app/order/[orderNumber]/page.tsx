import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { db } from '@/lib/db'
import { getSession, getStaff } from '@/lib/auth/dal'
import { formatToman, toPersianDigits } from '@/lib/format'
import { statusLabelFa } from '@/lib/order-status'
import { handoffLinks } from '@/lib/order'
import { OrderTimeline } from '@/components/order/OrderTimeline'
import { ReceiptUpload } from '@/components/order/ReceiptUpload'

export const metadata: Metadata = { title: 'سفارش', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderNumber: string }>
  searchParams: Promise<{ payment?: string }>
}) {
  const { orderNumber } = await params
  const { payment: paymentResult } = await searchParams

  const order = await db.order.findUnique({
    where: { orderNumber },
    include: { items: true, payments: { orderBy: { createdAt: 'desc' } } },
  })
  if (!order) notFound()

  /*
    A guest checkout has no account to tie the order to, so the order number is
    the key: six characters from a 32-letter alphabet, about a billion
    combinations, and nothing behind it but the order itself. An order that
    *does* belong to an account is additionally restricted to that account.
  */
  const session = await getSession()
  const isOwner = order.userId && session?.user?.id === order.userId
  if (order.userId && !isOwner && !(await getStaff())) notFound()

  const payment = order.payments[0]
  const awaitingReceipt = order.status === 'PENDING_PAYMENT' || order.status === 'PAYMENT_REVIEW'

  const bank = await db.setting.findUnique({ where: { key: 'payment.card_to_card' } })
  const card = (bank?.value ?? {}) as {
    cardNumber?: string
    cardHolder?: string
    bankNameFa?: string
    noteFa?: string
  }

  const address = order.addressSnapshot as {
    province?: string
    city?: string
    line1?: string
    postalCode?: string
  } | null

  const question = [
    `سلام! درباره‌ی سفارش ${order.orderNumber} سوال داشتم.`,
    '',
    ...order.items.map((item) => `• ${item.productNameFa} × ${toPersianDigits(item.quantity)}`),
    '',
    `جمع کل: ${formatToman(order.totalToman)}`,
  ].join('\n')

  return (
    <div className="px-6 pt-16 pb-24 sm:px-10">
      <div className="mx-auto max-w-3xl">
        <p className="text-sm text-gold">سفارش ثبت شد 💜</p>
        <h1 className="font-display mt-2 text-3xl text-cream md:text-4xl">
          شماره سفارش: <span dir="ltr">{order.orderNumber}</span>
        </h1>
        <p className="mt-3 text-base text-mauve">
          وضعیت: <span className="text-cream">{statusLabelFa(order.status)}</span>
        </p>

        {paymentResult === 'failed' && order.status === 'PENDING_PAYMENT' && (
          <p role="alert" className="mt-6 border-s-2 border-ruby ps-4 text-sm leading-loose text-mauve">
            پرداخت آنلاین انجام نشد و پولی از حسابت کم نشده (اگه کم شده باشه، بانک تا ۷۲ ساعت
            برمی‌گردونه). می‌تونی کارت به کارت کنی و رسید رو همین پایین آپلود کنی.
          </p>
        )}

        <OrderTimeline status={order.status} />

        {awaitingReceipt && (
          <section aria-labelledby="pay-heading" className="mt-12 border border-gold/40 p-6">
            <h2 id="pay-heading" className="font-display text-xl text-cream">
              پرداخت
            </h2>

            {card.cardNumber ? (
              <dl className="mt-5 space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-lilac">شماره کارت</dt>
                  <dd className="font-display text-lg text-gold" dir="ltr">
                    {card.cardNumber}
                  </dd>
                </div>
                {card.cardHolder && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-lilac">به نام</dt>
                    <dd className="text-mauve">{card.cardHolder}</dd>
                  </div>
                )}
                {card.bankNameFa && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-lilac">بانک</dt>
                    <dd className="text-mauve">{card.bankNameFa}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-4 border-t border-lilac/15 pt-3">
                  <dt className="text-lilac">مبلغ</dt>
                  <dd className="font-display text-lg text-gold">
                    {formatToman(order.totalToman)}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="mt-4 text-sm leading-loose text-mauve">
                اطلاعات کارت هنوز توی پنل ثبت نشده. برای هماهنگی پرداخت پیام بده.
              </p>
            )}

            {card.noteFa && <p className="mt-4 text-2xs leading-loose text-lilac">{card.noteFa}</p>}

            {payment?.rejectionReason && (
              <p role="alert" className="mt-4 text-sm text-ruby">
                رسید قبلی تأیید نشد: {payment.rejectionReason}
              </p>
            )}

            {payment?.receiptUrl && !payment.rejectionReason ? (
              <p className="mt-6 text-sm text-leaf">
                رسیدت دریافت شد و در حال بررسیه. به‌محض تأیید خبرت می‌کنیم.
              </p>
            ) : (
              <ReceiptUpload orderNumber={order.orderNumber} />
            )}
          </section>
        )}

        <section aria-labelledby="items-heading" className="mt-12">
          <h2 id="items-heading" className="font-display text-xl text-cream">
            اقلام سفارش
          </h2>
          <ul className="mt-5 divide-y divide-lilac/10 border-y border-lilac/10">
            {order.items.map((item) => {
              const options = (item.optionsSnapshot ?? {}) as Record<string, string>
              return (
                <li key={item.id} className="flex justify-between gap-4 py-4">
                  <div className="min-w-0">
                    <p className="text-sm text-cream">{item.productNameFa}</p>
                    {Object.keys(options).length > 0 && (
                      <p className="mt-1 text-2xs text-lilac">
                        {Object.entries(options)
                          .map(([label, value]) => `${label}: ${value}`)
                          .join('، ')}
                      </p>
                    )}
                    <p className="mt-1 text-2xs text-lilac">
                      تعداد: {toPersianDigits(item.quantity)}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm text-gold">{formatToman(item.lineTotalToman)}</p>
                </li>
              )
            })}
          </ul>

          <dl className="mt-5 space-y-2 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-mauve">جمع محصولات</dt>
              <dd className="text-cream">{formatToman(order.subtotalToman)}</dd>
            </div>
            {order.discountToman > 0 && (
              <div className="flex justify-between gap-4">
                <dt className="text-mauve">
                  تخفیف{order.couponCode ? ` (${order.couponCode})` : ''}
                </dt>
                <dd className="text-leaf">− {formatToman(order.discountToman)}</dd>
              </div>
            )}
            {order.shippingMethodNameFa && (
              <div className="flex justify-between gap-4">
                <dt className="text-mauve">ارسال ({order.shippingMethodNameFa})</dt>
                <dd className="text-cream">
                  {order.shippingToman > 0 ? formatToman(order.shippingToman) : 'در هماهنگی'}
                </dd>
              </div>
            )}
            <div className="flex justify-between gap-4 border-t border-lilac/15 pt-3">
              <dt className="text-mauve">مبلغ کل</dt>
              <dd className="font-display text-xl text-gold">{formatToman(order.totalToman)}</dd>
            </div>
          </dl>
        </section>

        {address?.line1 && (
          <section aria-labelledby="address-heading" className="mt-12">
            <h2 id="address-heading" className="font-display text-xl text-cream">
              آدرس تحویل
            </h2>
            <p className="mt-3 text-sm leading-loose text-mauve">
              {order.customerName} — {order.customerPhone}
              <br />
              {address.province}، {address.city}، {address.line1}
              {address.postalCode ? ` — کد پستی ${address.postalCode}` : ''}
            </p>
          </section>
        )}

        {order.trackingCode && (
          <p className="mt-10 text-sm text-mauve">
            کد رهگیری مرسوله:{' '}
            <span className="text-gold" dir="ltr">
              {order.trackingCode}
            </span>
          </p>
        )}

        {!order.userId && !session?.user && (
          <section aria-labelledby="account-cta" className="mt-12 border-s-2 border-gold ps-5">
            <h2 id="account-cta" className="text-base text-cream">
              این صفحه رو بعداً هم می‌خوای ببینی؟
            </h2>
            <p className="mt-2 text-sm leading-loose text-mauve">
              {order.customerEmail
                ? `با حساب گوگل ${order.customerEmail} وارد شو تا این سفارش و سفارش‌های بعدی توی حسابت بمونن.`
                : 'یه حساب بساز تا سفارش‌های بعدی و وضعیتشون توی حسابت بمونه. تا اون موقع، لینک همین صفحه رو نگه دار.'}
            </p>
            <a
              href={`/sign-in?next=${encodeURIComponent('/account/orders')}`}
              className="mt-3 inline-flex min-h-11 items-center text-sm text-gold underline underline-offset-4"
            >
              ورود یا ساخت حساب با گوگل
            </a>
          </section>
        )}

        <p className="mt-12 text-2xs leading-loose text-lilac">
          سوالی داری؟{' '}
          <a
            href={handoffLinks(question).whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            className="text-gold underline underline-offset-4"
          >
            توی واتساپ بپرس
          </a>
          .
        </p>
      </div>
    </div>
  )
}
