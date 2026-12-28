'use client'

import { useActionState, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { placeOrderAction, quoteAction, type FormState } from '@/app/actions/checkout'
import type { CartView } from '@/lib/cart-view'
import { formatToman, toPersianDigits } from '@/lib/format'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { cn } from '@/lib/cn'

/**
 * Checkout.
 *
 * Contact, then address and carrier, then a discount code, then payment. The
 * totals panel is the server's answer, not the browser's arithmetic: picking a
 * carrier or typing a code asks the server to re-price, so what the buyer is
 * shown and what the order charges come from the same function.
 *
 * Nothing here posts a price.
 */

export interface ShippingMethodView {
  id: string
  nameFa: string
  descriptionFa: string | null
  costToman: number
  estimatedDaysMin: number
  estimatedDaysMax: number
}

interface Quote {
  subtotalToman: number
  discountToman: number
  shippingToman: number
  totalToman: number
  allDigital: boolean
  couponError: string | null
}

export function CheckoutForm({
  cart,
  shippingMethods,
  defaultName,
  defaultEmail,
  defaultPhone,
  defaultAddress,
  paymentDriver,
  bankNoteFa,
  needsSignIn,
}: {
  cart: CartView
  shippingMethods: ShippingMethodView[]
  defaultName: string
  defaultEmail: string
  defaultPhone: string
  /** The signed-in buyer's default address, so a repeat order is a few taps. */
  defaultAddress?: { province: string; city: string; line1: string; postalCode: string }
  paymentDriver: 'card_to_card' | 'zarinpal' | 'mock'
  bankNoteFa: string
  /** Why this cart cannot be ordered without an account, or null if it can. */
  needsSignIn: string | null
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(placeOrderAction, null)

  const [shippingMethodId, setShippingMethodId] = useState(shippingMethods[0]?.id ?? '')
  const [couponCode, setCouponCode] = useState('')
  const [appliedCoupon, setAppliedCoupon] = useState('')
  const [quote, setQuote] = useState<Quote>(() => ({
    subtotalToman: cart.subtotalToman,
    discountToman: 0,
    shippingToman: 0,
    totalToman: cart.subtotalToman,
    allDigital: cart.lines.every((line) => line.isDigital),
    couponError: null,
  }))

  // Re-price whenever a choice changes. The server owns the arithmetic.
  useEffect(() => {
    let cancelled = false
    void quoteAction({ couponCode: appliedCoupon || undefined, shippingMethodId })
      .then((next) => {
        if (cancelled) return
        if (next.ok) setQuote(next.data)
        else setQuote((last) => ({ ...last, couponError: next.message }))
      })
      .catch(() => {
        // Keep the last good quote rather than showing nothing.
      })
    return () => {
      cancelled = true
    }
  }, [appliedCoupon, shippingMethodId])

  const fieldError = (name: string) => state?.fieldErrors?.[name]
  const needsAddress = !quote.allDigital

  const selectedMethod = useMemo(
    () => shippingMethods.find((m) => m.id === shippingMethodId),
    [shippingMethods, shippingMethodId],
  )

  return (
    <form action={formAction} className="mt-10 grid gap-14 lg:grid-cols-[1fr_0.75fr]">
      <div className="space-y-10">
        <section aria-labelledby="contact-heading">
          <h2 id="contact-heading" className="font-display text-xl text-cream">
            اطلاعات تماس
          </h2>
          <div className="mt-5 grid max-w-md gap-5">
            <Field
              label="نام و نام خانوادگی"
              name="customerName"
              defaultValue={defaultName}
              error={fieldError('customerName')}
              autoComplete="name"
              required
            />
            <Field
              label="شماره تماس"
              name="customerPhone"
              defaultValue={defaultPhone}
              error={fieldError('customerPhone')}
              hint="مثلاً ۰۹۱۲۳۴۵۶۷۸۹ — هماهنگی ارسال با همین شماره‌ست."
              inputMode="tel"
              autoComplete="tel"
              required
            />
            <Field
              label="ایمیل"
              name="customerEmail"
              defaultValue={defaultEmail}
              error={fieldError('customerEmail')}
              hint="برای فرستادن تأیید سفارش. اختیاری."
              autoComplete="email"
            />
          </div>
        </section>

        {needsAddress && (
          <>
            <section aria-labelledby="address-heading">
              <h2 id="address-heading" className="font-display text-xl text-cream">
                آدرس تحویل
              </h2>
              <div className="mt-5 grid max-w-md gap-5">
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field
                    label="استان"
                    name="province"
                    defaultValue={defaultAddress?.province}
                    error={fieldError('province')}
                    required
                  />
                  <Field
                    label="شهر"
                    name="city"
                    defaultValue={defaultAddress?.city}
                    error={fieldError('city')}
                    required
                  />
                </div>
                <Field
                  label="نشانی"
                  name="line1"
                  defaultValue={defaultAddress?.line1}
                  error={fieldError('line1')}
                  hint="خیابان، کوچه، پلاک، واحد."
                  multiline
                  required
                />
                <Field
                  label="کد پستی"
                  name="postalCode"
                  defaultValue={defaultAddress?.postalCode}
                  hint="اختیاری."
                  inputMode="numeric"
                  autoComplete="postal-code"
                />
              </div>
            </section>

            <section aria-labelledby="shipping-heading">
              <h2 id="shipping-heading" className="font-display text-xl text-cream">
                روش ارسال
              </h2>
              {fieldError('shippingMethodId') && (
                <p role="alert" className="mt-2 text-2xs text-ruby">
                  {fieldError('shippingMethodId')}
                </p>
              )}
              <input type="hidden" name="shippingMethodId" value={shippingMethodId} />
              <div className="mt-5 grid max-w-md gap-3">
                {shippingMethods.map((method) => (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => setShippingMethodId(method.id)}
                    aria-pressed={shippingMethodId === method.id}
                    className={cn(
                      'flex min-h-14 items-center justify-between gap-4 border px-4 py-3 text-start transition-colors',
                      shippingMethodId === method.id
                        ? 'border-gold'
                        : 'border-lilac/25 hover:border-lilac/60',
                    )}
                  >
                    <span>
                      <span className="block text-sm text-cream">{method.nameFa}</span>
                      <span className="mt-0.5 block text-2xs text-lilac">
                        {toPersianDigits(method.estimatedDaysMin)} تا{' '}
                        {toPersianDigits(method.estimatedDaysMax)} روز کاری
                      </span>
                    </span>
                    <span className="shrink-0 text-sm text-gold">
                      {method.costToman > 0 ? formatToman(method.costToman) : 'در هماهنگی'}
                    </span>
                  </button>
                ))}
              </div>
              {selectedMethod?.descriptionFa && (
                <p className="mt-3 max-w-md text-2xs leading-loose text-lilac">
                  {selectedMethod.descriptionFa}
                </p>
              )}
            </section>
          </>
        )}

        <section aria-labelledby="note-heading">
          <h2 id="note-heading" className="font-display text-xl text-cream">
            توضیح برای ما
          </h2>
          <div className="mt-5 max-w-md">
            <Field label="یادداشت سفارش" name="noteFa" hint="اختیاری." multiline />
          </div>
        </section>

        <section aria-labelledby="payment-heading">
          <h2 id="payment-heading" className="font-display text-xl text-cream">
            پرداخت
          </h2>
          <p className="mt-4 max-w-md text-sm leading-loose text-mauve">
            {paymentDriver === 'card_to_card'
              ? bankNoteFa
              : paymentDriver === 'mock'
                ? 'این نسخه نمایشیه: به یه درگاه آزمایشی می‌ری و هیچ پولی جابه‌جا نمی‌شه.'
                : 'بعد از ثبت سفارش به درگاه بانکی منتقل می‌شی.'}
          </p>
        </section>
      </div>

      <aside
        aria-label="خلاصه سفارش"
        className="lg:sticky lg:top-24 lg:h-fit lg:border-s lg:border-lilac/15 lg:ps-10"
      >
        <h2 className="font-display text-lg text-cream">خلاصه</h2>

        <ul className="mt-5 space-y-3">
          {cart.lines.map((line) => (
            <li key={line.key} className="flex justify-between gap-4 text-sm">
              <Link
                href={`/product/${line.productSlug}`}
                className="text-mauve transition-colors hover:text-cream"
              >
                {line.productNameFa}
                <span className="ms-2 text-lilac">×{toPersianDigits(line.quantity)}</span>
              </Link>
              <span className="shrink-0 text-gold">{formatToman(line.lineTotalToman)}</span>
            </li>
          ))}
        </ul>

        <div className="mt-6 border-t border-lilac/15 pt-4">
          <label htmlFor="coupon" className="text-sm text-mauve">
            کد تخفیف
          </label>
          <div className="mt-2 flex gap-2">
            <input
              id="coupon"
              value={couponCode}
              onChange={(event) => setCouponCode(event.target.value)}
              className="min-h-11 w-full border border-lilac/30 bg-transparent px-3 text-sm text-cream placeholder:text-lilac/60"
              placeholder="مثلاً LILLY10"
            />
            <Button
              type="button"
              variant="secondary"
              onClick={() => setAppliedCoupon(couponCode.trim())}
            >
              اعمال
            </Button>
          </div>
          <input type="hidden" name="couponCode" value={appliedCoupon} />
          {quote.couponError && (
            <p role="alert" className="mt-2 text-2xs text-ruby">
              {quote.couponError}
            </p>
          )}
          {appliedCoupon && !quote.couponError && quote.discountToman > 0 && (
            <p className="mt-2 text-2xs text-leaf">کد تخفیف اعمال شد.</p>
          )}
        </div>

        <dl className="mt-6 space-y-2 border-t border-lilac/15 pt-4 text-sm">
          <Row label="جمع محصولات" value={formatToman(quote.subtotalToman)} />
          {quote.discountToman > 0 && (
            <Row label="تخفیف" value={`− ${formatToman(quote.discountToman)}`} tone="leaf" />
          )}
          {!quote.allDigital && (
            <Row
              label="ارسال"
              value={quote.shippingToman > 0 ? formatToman(quote.shippingToman) : 'در هماهنگی'}
            />
          )}
        </dl>

        <div className="mt-4 flex items-baseline justify-between border-t border-lilac/15 pt-4">
          <span className="text-sm text-mauve">مبلغ قابل پرداخت</span>
          <span className="font-display text-2xl text-gold">{formatToman(quote.totalToman)}</span>
        </div>

        {state && (
          <p role="alert" className="mt-4 text-2xs leading-loose text-ruby">
            {state.message}
          </p>
        )}

        {needsSignIn ? (
          <div className="mt-6 border-s-2 border-gold ps-4">
            <p className="text-sm leading-loose text-mauve">{needsSignIn}</p>
            <ButtonLink href="/sign-in?next=/checkout" size="lg" className="mt-4 w-full">
              ورود به حساب
            </ButtonLink>
          </div>
        ) : (
          <Button type="submit" size="lg" loading={pending} className="mt-6 w-full">
            ثبت سفارش
          </Button>
        )}

        <p className="mt-3 text-2xs leading-loose text-lilac">
          محصولات آماده همین موقع پرداخت می‌شن؛ فقط سفارش اختصاصی بعد از هماهنگیه.
        </p>
      </aside>
    </form>
  )
}

function Row({ label, value, tone }: { label: string; value: string; tone?: 'leaf' }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-mauve">{label}</dt>
      <dd className={tone === 'leaf' ? 'text-leaf' : 'text-cream'}>{value}</dd>
    </div>
  )
}
