import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { db } from '@/lib/db'
import { getSession, getStaff } from '@/lib/auth/dal'
import { formatTehran, formatToman, toPersianDigits } from '@/lib/format'
import { statusLabelFa } from '@/lib/order-status'
import { handoffLinks } from '@/lib/order'
import { mayOpenOrder } from '@/lib/order-access'
import { activeProvider, isGateway } from '@/lib/payment'
import { settleOpenPayments } from '@/lib/payments'
import { getBankCard } from '@/lib/settings'
import { OrderTimeline } from '@/components/order/OrderTimeline'
import { ReceiptUpload } from '@/components/order/ReceiptUpload'
import { RetryPayment } from '@/components/order/RetryPayment'
import { CopyButton } from '@/components/ui/CopyButton'

export const metadata: Metadata = {
  title: 'سفارش',
  robots: { index: false, follow: false },
  // The address of this page is a secret; no link on it may pass it on.
  referrer: 'no-referrer',
}
export const dynamic = 'force-dynamic'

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

  const card = await getBankCard()
  // Beside a gateway, a transfer is offered only when there is a card to send it
  // to. Whoever chose it, or already sent a receipt, always finds it here.
  const transfer = !online || Boolean(card.cardNumber) || byTransfer || Boolean(receipt)
  const transferFirst = payment?.provider === 'CARD_TO_CARD'
  const orTransfer = transfer ? ' یا کارت به کارت کنی و رسید رو همین پایین بفرستی' : ''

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

  const byCard = transfer && (
    <div key="transfer">
      <h3 className="font-bold text-strong">کارت به کارت</h3>
      {card.cardNumber ? (
        <dl className="mt-3 space-y-2 text-sm">
          <div className="rounded-2xl bg-surface p-4">
            <dt className="text-soft">شماره کارت</dt>
            <dd className="mt-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <span dir="ltr" className="text-lg font-bold tracking-wide text-strong">
                {toPersianDigits(card.cardNumber.replace(/(.{4})(?=.)/g, '$1 '))}
              </span>
              <CopyButton text={card.cardNumber} label="کپی شماره کارت" />
            </dd>
          </div>
          {card.cardHolder && <Row label="به نام" value={card.cardHolder} />}
          {card.bankNameFa && <Row label="بانک" value={card.bankNameFa} />}
        </dl>
      ) : (
        <p className="mt-3 text-sm leading-loose">
          شماره کارت هنوز توی سایت نیست. برای هماهنگی پرداخت توی واتساپ بهمون پیام بده.
        </p>
      )}

      {card.noteFa && <p className="mt-3 text-2xs leading-loose text-soft">{card.noteFa}</p>}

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
    </div>
  )
  const byGateway = online && (
    <div key="online">
      <h3 className="font-bold text-strong">پرداخت آنلاین</h3>
      <RetryPayment
        orderNumber={order.orderNumber}
        accessKey={order.accessToken}
        label={order.payments.some((p) => isGateway(p.provider)) ? 'تلاش دوباره' : 'پرداخت آنلاین'}
      />
    </div>
  )

  return (
    <div className="px-6 pt-16 pb-24 sm:px-10">
      <div className="mx-auto max-w-3xl">
        <p className="text-sm text-brand">
          {order.status === 'CANCELLED' ? 'این سفارش لغو شده' : 'سفارش ثبت شد 💜'}
        </p>
        <h1 className="font-display mt-2 text-3xl text-strong md:text-4xl">
          شماره سفارش: <span dir="ltr" className="whitespace-nowrap">{order.orderNumber}</span>
        </h1>
        <p className="mt-3 text-base text-body">
          وضعیت: <span className="text-strong">{statusLabelFa(order.status)}</span>
        </p>

        {paymentResult === 'not-started' && unpaid && !unverified && (
          <p role="alert" className="mt-6 border-s-2 border-brand ps-4 text-sm leading-loose text-body">
            سفارشت ثبت و محفوظه، ولی درگاه بانکی باز نشد و پرداخت هنوز شروع نشده. پولی از حسابت کم
            نشده. می‌تونی دوباره امتحان کنی{orTransfer}.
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
            برمی‌گردونه). می‌تونی دوباره امتحان کنی{orTransfer}.
          </p>
        )}

        {unpaid && !unverified && order.expiresAt && (
          <p className="mt-6 text-sm leading-loose text-body">
            این سفارش تا{' '}
            <time dateTime={order.expiresAt.toISOString()} className="text-strong">
              {formatTehran(order.expiresAt, { weekday: 'long', hour: '2-digit', minute: '2-digit' })}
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

        <OrderTimeline order={order} byTransfer={byTransfer} />

        {awaitingReceipt && (
          <section aria-labelledby="pay-heading" className="mt-10 rounded-2xl border border-edge p-5 sm:p-6">
            <h2 id="pay-heading" className="font-display text-xl text-strong">
              پرداخت
            </h2>
            <p className="mt-2 flex items-baseline justify-between gap-4">
              مبلغ
              <strong className="font-display text-xl text-brand">{formatToman(order.totalToman)}</strong>
            </p>

            <div className="mt-5 space-y-8">{transferFirst ? [byCard, byGateway] : [byGateway, byCard]}</div>
          </section>
        )}

        {order.giftNoteFa && (
          <section aria-labelledby="gift-heading" className="mt-10 rounded-tile bg-surface p-5">
            <h2 id="gift-heading" className="font-bold text-strong">
              متن کارت هدیه
            </h2>
            <p className="mt-1 leading-loose whitespace-pre-line">{order.giftNoteFa}</p>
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

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-body">{label}</dt>
      <dd className="text-strong">{value}</dd>
    </div>
  )
}
