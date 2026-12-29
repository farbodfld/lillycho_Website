import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { db } from '@/lib/db'
import { getSession, getStaff } from '@/lib/auth/dal'
import { formatToman, toPersianDigits } from '@/lib/format'
import { statusLabelFa } from '@/lib/order-status'
import { handoffLinks } from '@/lib/order'
import { mayOpenOrder } from '@/lib/order-access'
import { activeProvider, isGateway } from '@/lib/payment'
import { settleOpenPayments } from '@/lib/payments'
import { OrderTimeline } from '@/components/order/OrderTimeline'
import { ReceiptUpload } from '@/components/order/ReceiptUpload'
import { RetryPayment } from '@/components/order/RetryPayment'

export const metadata: Metadata = {
  title: 'سفارش',
  robots: { index: false, follow: false },
  // The address of this page is a secret; no link on it may pass it on.
  referrer: 'no-referrer',
}
export const dynamic = 'force-dynamic'

/** Read on a server in another country, so the time zone has to be named. */
const deadline = (date: Date) =>
  new Intl.DateTimeFormat('fa-IR', {
    timeZone: 'Asia/Tehran',
    weekday: 'long',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderNumber: string }>
  searchParams: Promise<{ payment?: string | string[]; key?: string | string[] }>
}) {
  const { orderNumber } = await params
  const { payment: paymentResult, key } = await searchParams
  const session = await getSession()

  const readOrder = () =>
    db.order.findUnique({
      where: { orderNumber },
      include: { items: true, payments: { orderBy: { createdAt: 'desc' } } },
    })
  let order = await readOrder()
  if (!order) notFound()

  // The owner, the holder of the secret link, or staff. For anyone else there
  // is no such order: the number alone must not even confirm that it exists.
  const mayOpen = mayOpenOrder(order, {
    userId: session?.user?.id,
    key: typeof key === 'string' ? key : null,
  })
  if (!mayOpen && !(await getStaff())) notFound()

  // Opened at the gateway and never settled: it did not answer, or the buyer
  // closed the page there. Ask before showing anything.
  if (order.payments.some((p) => isGateway(p.provider) && p.status === 'PENDING' && p.authority)) {
    await settleOpenPayments({ orderIds: [order.id] })
    order = await readOrder()
    if (!order) notFound()
  }

  const unverified = order.payments.some((p) => p.unverifiedSince)
  const receipt = order.payments.find((p) => p.provider === 'CARD_TO_CARD')
  // The payment that counted, or the latest one while none has.
  const payment = order.payments.find((p) => p.status === 'APPROVED') ?? order.payments[0]
  const byTransfer = order.status === 'PAYMENT_REVIEW' || payment?.provider === 'CARD_TO_CARD'
  const underReview = receipt?.status === 'AWAITING_REVIEW' && Boolean(receipt.receiptUrl)
  const unpaid = order.status === 'PENDING_PAYMENT'
  const awaitingReceipt = unpaid || order.status === 'PAYMENT_REVIEW'
  const closedUnpaid = order.status === 'CANCELLED' && !order.paidAt
  const online = unpaid && !unverified && isGateway(activeProvider())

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
        <p className="text-sm text-brand">
          {order.status === 'CANCELLED' ? 'این سفارش لغو شده' : 'سفارش ثبت شد 💜'}
        </p>
        <h1 className="font-display mt-2 text-3xl text-strong md:text-4xl">
          شماره سفارش: <span dir="ltr">{order.orderNumber}</span>
        </h1>
        <p className="mt-3 text-base text-body">
          وضعیت: <span className="text-strong">{statusLabelFa(order.status)}</span>
        </p>

        {paymentResult === 'not-started' && unpaid && !unverified && (
          <p role="alert" className="mt-6 border-s-2 border-brand ps-4 text-sm leading-loose text-body">
            سفارشت ثبت و محفوظه، ولی درگاه بانکی باز نشد و پرداخت هنوز شروع نشده. پولی از حسابت کم
            نشده. می‌تونی دوباره امتحان کنی یا کارت به کارت کنی و رسید رو همین پایین بفرستی.
          </p>
        )}

        {unverified && (
          <p role="alert" className="mt-6 border-s-2 border-brand ps-4 text-sm leading-loose text-body">
            بانک هنوز نتیجه‌ی پرداختت رو به ما نگفته. اگه پول از حسابت کم شده، دوباره پرداخت نکن؛
            سفارشت محفوظه و خودمون دوباره می‌پرسیم. چند دقیقه دیگه همین صفحه رو تازه کن.
          </p>
        )}

        {paymentResult === 'failed' && unpaid && !unverified && (
          <p role="alert" className="mt-6 border-s-2 border-danger ps-4 text-sm leading-loose text-body">
            پرداخت آنلاین انجام نشد و پولی از حسابت کم نشده (اگه کم شده باشه، بانک تا ۷۲ ساعت
            برمی‌گردونه). می‌تونی دوباره امتحان کنی، یا کارت به کارت کنی و رسید رو همین پایین آپلود کنی.
          </p>
        )}

        {unpaid && !unverified && order.expiresAt && (
          <p className="mt-6 text-sm leading-loose text-body">
            این سفارش تا{' '}
            <time dateTime={order.expiresAt.toISOString()} className="text-strong">
              {deadline(order.expiresAt)}
            </time>{' '}
            برات کنار گذاشته می‌شه. اگه تا اون موقع پرداخت نشه، خودبه‌خود لغو می‌شه.
          </p>
        )}

        {closedUnpaid && (
          <p className="mt-6 border-s-2 border-danger ps-4 text-sm leading-loose text-body">
            {order.expiredAt
              ? 'پرداخت این سفارش تا مهلتش انجام نشد و سفارش لغو شد. می‌تونی دوباره سفارش بدی.'
              : 'این سفارش قبل از پرداخت لغو شد.'}{' '}
            {underReview
              ? 'رسیدی که فرستادی رسیده؛ بررسیش می‌کنیم و باهات تماس می‌گیریم.'
              : 'اگه پولش رو کارت به کارت کرده بودی، رسیدش رو همین‌جا بفرست تا پیگیری کنیم.'}
          </p>
        )}
        {closedUnpaid && !underReview && (
          <ReceiptUpload orderNumber={order.orderNumber} accessKey={order.accessToken} />
        )}

        <OrderTimeline status={order.status} byTransfer={byTransfer} />

        {awaitingReceipt && (
          <section aria-labelledby="pay-heading" className="mt-12 rounded-2xl border border-edge p-6">
            <h2 id="pay-heading" className="font-display text-xl text-strong">
              پرداخت
            </h2>

            {online && (
              <>
                <p className="mt-4 text-sm leading-loose text-body">پرداخت آنلاین با درگاه بانکی:</p>
                <RetryPayment orderNumber={order.orderNumber} accessKey={order.accessToken} />
                <p className="mt-8 border-t border-line pt-6 text-sm text-body">
                  یا کارت به کارت کن و رسیدش رو بفرست:
                </p>
              </>
            )}

            {card.cardNumber ? (
              <dl className="mt-5 space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-soft">شماره کارت</dt>
                  <dd className="font-display text-lg text-brand" dir="ltr">
                    {card.cardNumber}
                  </dd>
                </div>
                {card.cardHolder && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-soft">به نام</dt>
                    <dd className="text-body">{card.cardHolder}</dd>
                  </div>
                )}
                {card.bankNameFa && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-soft">بانک</dt>
                    <dd className="text-body">{card.bankNameFa}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-4 border-t border-line pt-3">
                  <dt className="text-soft">مبلغ</dt>
                  <dd className="font-display text-lg text-brand">
                    {formatToman(order.totalToman)}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="mt-4 text-sm leading-loose text-body">
                اطلاعات کارت هنوز توی پنل ثبت نشده. برای هماهنگی پرداخت پیام بده.
              </p>
            )}

            {card.noteFa && <p className="mt-4 text-2xs leading-loose text-soft">{card.noteFa}</p>}

            {receipt?.status === 'REJECTED' && (
              <p role="alert" className="mt-4 text-sm text-danger">
                رسید قبلی تأیید نشد: {receipt.rejectionReason}
              </p>
            )}

            {underReview ? (
              <p className="mt-6 text-sm text-ok">
                رسیدت دریافت شد و در حال بررسیه. به‌محض تأیید خبرت می‌کنیم.
              </p>
            ) : (
              <ReceiptUpload orderNumber={order.orderNumber} accessKey={order.accessToken} />
            )}
          </section>
        )}

        <section aria-labelledby="items-heading" className="mt-12">
          <h2 id="items-heading" className="font-display text-xl text-strong">
            اقلام سفارش
          </h2>
          <ul className="mt-5 divide-y divide-line border-y border-line">
            {order.items.map((item) => {
              const options = (item.optionsSnapshot ?? {}) as Record<string, string>
              return (
                <li key={item.id} className="flex justify-between gap-4 py-4">
                  <div className="min-w-0">
                    <p className="text-sm text-strong">{item.productNameFa}</p>
                    {Object.keys(options).length > 0 && (
                      <p className="mt-1 text-2xs text-soft">
                        {Object.entries(options)
                          .map(([label, value]) => `${label}: ${value}`)
                          .join('، ')}
                      </p>
                    )}
                    <p className="mt-1 text-2xs text-soft">
                      تعداد: {toPersianDigits(item.quantity)}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm text-brand">{formatToman(item.lineTotalToman)}</p>
                </li>
              )
            })}
          </ul>

          <dl className="mt-5 space-y-2 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-body">جمع محصولات</dt>
              <dd className="text-strong">{formatToman(order.subtotalToman)}</dd>
            </div>
            {order.discountToman > 0 && (
              <div className="flex justify-between gap-4">
                <dt className="text-body">
                  تخفیف{order.couponCode ? ` (${order.couponCode})` : ''}
                </dt>
                <dd className="text-ok">− {formatToman(order.discountToman)}</dd>
              </div>
            )}
            {order.shippingMethodNameFa && (
              <div className="flex justify-between gap-4">
                <dt className="text-body">ارسال ({order.shippingMethodNameFa})</dt>
                <dd className="text-strong">
                  {order.shippingToman > 0 ? formatToman(order.shippingToman) : 'در هماهنگی'}
                </dd>
              </div>
            )}
            <div className="flex justify-between gap-4 border-t border-line pt-3">
              <dt className="text-body">مبلغ کل</dt>
              <dd className="font-display text-xl text-brand">{formatToman(order.totalToman)}</dd>
            </div>
          </dl>
        </section>

        {address?.line1 && (
          <section aria-labelledby="address-heading" className="mt-12">
            <h2 id="address-heading" className="font-display text-xl text-strong">
              آدرس تحویل
            </h2>
            <p className="mt-3 text-sm leading-loose text-body">
              {order.customerName} — {order.customerPhone}
              <br />
              {address.province}، {address.city}، {address.line1}
              {address.postalCode ? ` — کد پستی ${address.postalCode}` : ''}
            </p>
          </section>
        )}

        {order.trackingCode && (
          <p className="mt-10 text-sm text-body">
            کد رهگیری مرسوله:{' '}
            <span className="text-brand" dir="ltr">
              {order.trackingCode}
            </span>
          </p>
        )}

        {!order.userId && !session?.user && (
          <section aria-labelledby="account-cta" className="mt-12 border-s-2 border-brand ps-5">
            <h2 id="account-cta" className="text-base text-strong">
              این صفحه رو بعداً هم می‌خوای ببینی؟
            </h2>
            <p className="mt-2 text-sm leading-loose text-body">
              با همین شماره‌ی {order.customerPhone}
              {order.customerEmail && ` یا حساب گوگل ${order.customerEmail}`} وارد شو تا این سفارش و
              سفارش‌های بعدی توی حسابت بمونن. تا اون موقع، لینک همین صفحه رو نگه دار.
            </p>
            <a
              href={`/sign-in?next=${encodeURIComponent('/account/orders')}`}
              className="mt-3 inline-flex min-h-11 items-center text-sm text-brand underline underline-offset-4"
            >
              ورود یا ساخت حساب
            </a>
          </section>
        )}

        <p className="mt-12 text-2xs leading-loose text-soft">
          سوالی داری؟{' '}
          <a
            href={handoffLinks(question).whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            className="text-brand underline underline-offset-4"
          >
            توی واتساپ بپرس
          </a>
          .
        </p>
      </div>
    </div>
  )
}
