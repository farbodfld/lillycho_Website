import { requireAdmin } from '@/lib/auth/dal'
import { db } from '@/lib/db'
import { activeDriverName } from '@/lib/payment'
import { BankCardForm } from '@/components/admin/StoreForms'

export const dynamic = 'force-dynamic'

export default async function AdminSettings() {
  await requireAdmin()
  const setting = await db.setting.findUnique({ where: { key: 'payment.card_to_card' } })
  const card = (setting?.value ?? {}) as Partial<Record<'cardNumber' | 'cardHolder' | 'bankNameFa' | 'noteFa', string>>
  const driver = activeDriverName()

  return (
    <div className="space-y-14">
      <section aria-labelledby="payment-heading">
        <h2 id="payment-heading" className="font-display text-xl text-cream">
          پرداخت
        </h2>
        <p className="mt-2 text-sm text-mauve">
          درگاه فعال:{' '}
          <span className="text-gold">{{ zarinpal: 'زرین‌پال', mock: 'درگاه آزمایشی', card_to_card: 'کارت به کارت' }[driver]}</span>
        </p>
        <p className="mt-2 max-w-2xl text-2xs leading-loose text-lilac">
          درگاه با متغیر محیطی <span dir="ltr">PAYMENT_DRIVER</span> انتخاب می‌شه. زرین‌پال فقط وقتی
          روشن می‌شه که <span dir="ltr">ZARINPAL_MERCHANT_ID</span> هم تنظیم شده باشه؛ تا اون موقع
          کارت به کارت فعاله.
        </p>
      </section>

      <section aria-labelledby="card-heading">
        <h2 id="card-heading" className="font-display text-xl text-cream">
          کارت برای کارت به کارت
        </h2>
        <p className="mt-2 mb-6 max-w-2xl text-2xs leading-loose text-lilac">
          این کارت توی صفحه‌ی سفارش به مشتری نشون داده می‌شه. تا وقتی خالیه، مشتری فقط می‌بینه که
          برای هماهنگی پرداخت پیام بده — پس قبل از باز کردن فروشگاه پرش کن.
        </p>
        <BankCardForm
          card={{
            cardNumber: card.cardNumber ?? '',
            cardHolder: card.cardHolder ?? '',
            bankNameFa: card.bankNameFa ?? '',
            noteFa: card.noteFa ?? '',
          }}
        />
      </section>
    </div>
  )
}
