import type { Metadata } from 'next'
import { realEmail } from '@/lib/account-email'
import { db } from '@/lib/db'
import { getCart } from '@/lib/cart'
import { getSession } from '@/lib/auth/dal'
import { DIGITAL_NEEDS_ACCOUNT } from '@/lib/orders'
import { activeDriverName } from '@/lib/payment'
import { waysToPay } from '@/lib/payment/methods'
import { PRIVATE } from '@/lib/seo'
import { getBankCard, getGiftCardPrice, getOrderDays } from '@/lib/settings'
import { CheckoutForm } from '@/components/checkout/CheckoutForm'
import { ButtonLink } from '@/components/ui/Button'

export const metadata: Metadata = { title: 'ثبت سفارش', robots: PRIVATE }

/** Reads the cart cookie and the session, so it can never be prerendered. */
export const dynamic = 'force-dynamic'

export default async function CheckoutPage() {
  const [cart, session, shippingMethods] = await Promise.all([
    getCart(),
    getSession(),
    db.shippingMethod.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }),
  ])

  if (cart.lines.length === 0) {
    return (
      <div className="px-6 pt-16 pb-24 sm:px-10">
        <div className="mx-auto max-w-2xl border-y border-line py-20 text-center">
          <h1 className="font-display text-3xl text-strong">هنوز چیزی توی سبد نیست</h1>
          <p className="mt-4 text-base text-body">اول یه چیزی انتخاب کن، بعد اینجا ادامه بده.</p>
          <ButtonLink href="/products" className="mt-8">
            دیدن محصولات
          </ButtonLink>
        </div>
      </div>
    )
  }

  const [ways, bank, days, giftCardToman, address] = await Promise.all([
    waysToPay(),
    getBankCard(),
    getOrderDays(),
    getGiftCardPrice(),
    session
      ? db.address.findFirst({
          where: { userId: session.user.id },
          orderBy: [{ isDefault: 'desc' }, { updatedAt: 'desc' }],
        })
      : null,
  ])
  const WAYS = {
    online: {
      titleFa: 'پرداخت آنلاین',
      textFa:
        activeDriverName() === 'mock'
          ? 'این نسخه نمایشیه: به یه درگاه آزمایشی می‌ری و هیچ پولی جابه‌جا نمی‌شه.'
          : 'به درگاه زرین‌پال می‌ری و با هر کارت بانکی پرداخت می‌کنی.',
    },
    card: {
      titleFa: 'کارت به کارت',
      textFa: `شماره کارت رو بعد از ثبت سفارش می‌بینی. ${bank.noteFa}`.trim(),
    },
  }

  return (
    <div className="px-6 pt-16 pb-24 sm:px-10">
      <div className="mx-auto max-w-5xl">
        <h1 className="font-display text-4xl text-strong md:text-5xl">ثبت سفارش</h1>
        <CheckoutForm
          cart={cart}
          shippingMethods={shippingMethods.map((m) => ({
            id: m.id,
            nameFa: m.nameFa,
            descriptionFa: m.descriptionFa,
            costToman: m.costToman,
          }))}
          defaultName={session?.user?.name ?? ''}
          defaultEmail={realEmail(session?.user?.email)}
          defaultPhone={session?.user?.phone || address?.phone || ''}
          defaultAddress={
            address
              ? {
                  province: address.province,
                  city: address.city,
                  line1: address.line1,
                  postalCode: address.postalCode ?? '',
                }
              : undefined
          }
          needsSignIn={
            !session && cart.lines.some((line) => line.isDigital) ? DIGITAL_NEEDS_ACCOUNT : null
          }
          payments={ways.map((value) => ({ value, ...WAYS[value] }))}
          readyDays={days.ready}
          giftCardToman={giftCardToman}
        />
      </div>
    </div>
  )
}
