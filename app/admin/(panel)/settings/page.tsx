import { AiSettings } from '@/components/admin/AiSettings'
import { aiConfig } from '@/lib/ai/model'
import { readUse } from '@/lib/ai/quota'
import { requireAdmin } from '@/lib/auth/dal'
import { activeDriverName } from '@/lib/payment'
import { getAiCheck, getBankCard, getGiftCardPrice, getOrderDays, getOwnerPhones, isAiSwitchedOn } from '@/lib/settings'
import { BankCardForm, GiftCardForm, OrderDaysForm, OwnerPhonesForm } from '@/components/admin/StoreForms'

export const dynamic = 'force-dynamic'

/** Only the owner sees this, so only for the owner is it read. */
async function readAi() {
  const config = aiConfig()
  const [on, check, use] = await Promise.all([isAiSwitchedOn(), getAiCheck(), readUse()])
  return { on, check, use, ...('problem' in config ? { problem: config.problem } : { host: config.host, model: config.model }) }
}

export default async function AdminSettings() {
  const me = await requireAdmin()
  const [card, days, giftPrice, phones] = await Promise.all([getBankCard(), getOrderDays(), getGiftCardPrice(), getOwnerPhones()])
  const driver = activeDriverName()
  const ai = me.role === 'owner' ? await readAi() : null

  return (
    <div className="space-y-14">
      <section aria-labelledby="payment-heading">
        <h2 id="payment-heading" className="font-display text-xl text-strong">
          پرداخت
        </h2>
        <p className="mt-2 text-sm text-body">
          درگاه فعال:{' '}
          <span className="text-brand">{{ zarinpal: 'زرین‌پال', mock: 'درگاه آزمایشی', card_to_card: 'کارت به کارت' }[driver]}</span>
        </p>
        <p className="mt-2 max-w-2xl text-sm leading-loose text-soft">
          درگاه با متغیر محیطی <span dir="ltr">PAYMENT_DRIVER</span> انتخاب می‌شه. زرین‌پال فقط وقتی
          روشن می‌شه که <span dir="ltr">ZARINPAL_MERCHANT_ID</span> هم تنظیم شده باشه؛ تا اون موقع
          کارت به کارت فعاله.
        </p>
      </section>

      <section aria-labelledby="card-heading">
        <h2 id="card-heading" className="font-display text-xl text-strong">
          کارت برای کارت به کارت
        </h2>
        <p className="mt-2 mb-6 max-w-2xl text-sm leading-loose text-soft">
          این کارت توی صفحه‌ی سفارش به مشتری نشون داده می‌شه. تا وقتی خالیه، مشتری فقط می‌بینه که
          برای هماهنگی پرداخت پیام بده — پس قبل از باز کردن فروشگاه پرش کن. وقتی درگاه روشنه، کارت به
          کارت فقط با پر بودن شماره کارت کنارش پیشنهاد می‌شه.
        </p>
        <BankCardForm card={card} />
      </section>

      <section aria-labelledby="days-heading">
        <h2 id="days-heading" className="font-display text-xl text-strong">
          زمان ارسال
        </h2>
        <p className="mt-2 mb-6 max-w-2xl text-sm leading-loose text-soft">
          همه‌ی صفحه‌هایی که از زمان حرف می‌زنن (محصول، ثبت سفارش، سوال‌ها، شرایط و سفارش اختصاصی)
          همین عددها رو نشون می‌دن.
        </p>
        <OrderDaysForm days={days} />
      </section>

      <section aria-labelledby="gift-heading">
        <h2 id="gift-heading" className="font-display text-xl text-strong">
          کارت هدیه
        </h2>
        <p className="mt-2 mb-6 max-w-2xl text-sm leading-loose text-soft">
          مشتری متن کارت رو توی صفحه‌ی محصول یا موقع ثبت سفارش می‌نویسه. هر سفارش یه کارت داره.
        </p>
        <GiftCardForm priceToman={giftPrice} />
      </section>

      <section aria-labelledby="phones-heading">
        <h2 id="phones-heading" className="font-display text-xl text-strong">
          شماره‌های مدیر فروشگاه
        </h2>
        <p className="mt-2 mb-6 max-w-2xl text-sm leading-loose text-soft">
          خبر سفارش تازه و رسید به این شماره‌ها می‌ره. پیامک هنوز وصل نشده، پس فعلاً این پیام‌ها فقط توی
          «پیام‌های ارسال‌شده» ثبت می‌شن.
        </p>
        {me.role === 'owner' ? (
          <OwnerPhonesForm phones={phones} />
        ) : (
          <p className="text-sm text-body">فقط مدیر اصلی این شماره‌ها رو می‌بینه و عوض می‌کنه.</p>
        )}
      </section>

      {ai && <AiSettings {...ai} />}
    </div>
  )
}
