import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Button, ButtonLink } from '@/components/ui/Button'
import { isDemo } from '@/lib/app-env'
import { db } from '@/lib/db'
import { formatToman } from '@/lib/format'
import { orderPath } from '@/lib/order-access'

export const metadata: Metadata = {
  title: 'پرداخت آزمایشی',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}
export const dynamic = 'force-dynamic'

const CHOICES = [
  { value: 'pay', labelFa: 'پرداخت می‌کنم', hintFa: 'پرداخت موفق، و برگشت به فروشگاه.' },
  { value: 'cancel', labelFa: 'انصراف', hintFa: 'خریدار پشیمون می‌شه و برمی‌گرده.' },
  { value: 'fail', labelFa: 'پرداخت ناموفق', hintFa: 'بانک کارت رو قبول نمی‌کنه.' },
  {
    value: 'silent',
    labelFa: 'پرداخت می‌کنم، ولی درگاه جواب نده',
    hintFa: 'پول کم می‌شه، ولی بانک تا ۲ دقیقه به فروشگاه جواب نمی‌ده.',
  },
  {
    value: 'close',
    labelFa: 'پرداخت می‌کنم و مرورگر رو می‌بندم',
    hintFa: 'پول کم می‌شه، ولی خریدار هیچ‌وقت به فروشگاه برنمی‌گرده.',
  },
] as const

/** The demo's pretend bank. It does not exist outside APP_ENV=demo. */
export default async function MockGateway({ params }: { params: Promise<{ authority: string }> }) {
  if (!isDemo()) notFound()
  const { authority } = await params
  const payment = await db.payment.findUnique({ where: { authority }, include: { order: true } })
  if (payment?.provider !== 'MOCK') notFound()
  const bank = await db.mockBankPayment.findUnique({ where: { authority } })

  const closed = bank?.paid && payment.status === 'PENDING'
  const settled = payment.status === 'APPROVED'

  return (
    <div className="px-6 pt-16 pb-24 sm:px-10">
      <div className="mx-auto max-w-xl rounded-2xl border border-edge p-6 sm:p-10">
        <p className="inline-block rounded-full bg-plum px-4 py-1 text-sm font-medium text-white">پرداخت آزمایشی</p>
        <h1 className="font-display mt-5 text-3xl text-strong">درگاه آزمایشی</h1>
        <p className="mt-3 text-sm leading-loose text-body">
          اینجا بانک واقعی نیست و هیچ پولی جابه‌جا نمی‌شه. شماره‌ی کارت هم لازم نیست.
        </p>
        <dl className="mt-6 space-y-2 border-y border-line py-4 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-soft">سفارش</dt>
            <dd className="text-strong" dir="ltr">
              {payment.order.orderNumber}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-soft">مبلغ</dt>
            <dd className="font-display text-lg text-brand">{formatToman(payment.amountToman)}</dd>
          </div>
        </dl>

        <form method="post" action="/api/mock-gateway" className="mt-6">
          <input type="hidden" name="authority" value={authority} />
          {settled ? (
            <>
              <p className="text-sm leading-loose text-body">این پرداخت قبلاً انجام و تأیید شده.</p>
              <ButtonLink href={orderPath(payment.order)} className="mt-6">
                دیدن سفارش
              </ButtonLink>
            </>
          ) : closed ? (
            <>
              <h2 className="font-display text-xl text-strong">پول پرداخت شد و مرورگر بسته شد</h2>
              <p className="mt-3 text-sm leading-loose text-body">
                فروشگاه هنوز از این پرداخت خبر نداره. سفارش تا نیم ساعت منتظر می‌مونه و قبل از لغو،
                فروشگاه خودش از بانک می‌پرسه. برای دیدن نتیجه لازم نیست نیم ساعت صبر کنی:
              </p>
              <Button type="submit" name="choice" value="skip-wait" size="lg" className="mt-6">
                نیم ساعت رو بگذرون
              </Button>
            </>
          ) : (
            <ul className="space-y-5">
              {CHOICES.map((choice, index) => (
                <li key={choice.value}>
                  <Button
                    type="submit"
                    name="choice"
                    value={choice.value}
                    variant={index === 0 ? 'primary' : 'secondary'}
                    className="w-full"
                  >
                    {choice.labelFa}
                  </Button>
                  <p className="mt-1.5 text-2xs leading-relaxed text-soft">{choice.hintFa}</p>
                </li>
              ))}
            </ul>
          )}
        </form>
      </div>
    </div>
  )
}
