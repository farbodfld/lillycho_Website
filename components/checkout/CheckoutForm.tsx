'use client'

import { startTransition, useActionState, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { placeOrderAction, quoteAction, type FormState } from '@/app/actions/checkout'
import { tooFew, type CartView } from '@/lib/cart-view'
import { formatDays, formatToman, toPersianDigits, type DayRange } from '@/lib/format'
import { useCount } from '@/lib/useCount'
import { READY_PAID_FA } from '@/data/site'
import { GiftNote } from '@/components/product/GiftNote'
import { Button, ButtonLink } from '@/components/ui/Button'
import { ChoiceCards } from '@/components/ui/ChoiceCards'
import { Field } from '@/components/ui/Field'
import { ProvinceCity } from '@/components/ui/ProvinceCity'

/**
 * Checkout.
 *
 * Contact, address and carrier, the gift card, then how to pay. The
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
}

interface Quote {
  subtotalToman: number
  discountToman: number
  shippingToman: number
  giftCardToman: number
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
  payments,
  readyDays,
  giftCardToman,
  needsSignIn,
}: {
  cart: CartView
  shippingMethods: ShippingMethodView[]
  defaultName: string
  defaultEmail: string
  defaultPhone: string
  /** The signed-in buyer's default address, so a repeat order is a few taps. */
  defaultAddress?: { province: string; city: string; line1: string; postalCode: string }
  /** The ways to pay, the main one first. */
  payments: { value: string; titleFa: string; textFa: string }[]
  readyDays: DayRange
  giftCardToman: number
  /** Why this cart cannot be ordered without an account, or null if it can. */
  needsSignIn: string | null
}) {
  useCount('checkout.start')
  const [state, formAction, pending] = useActionState<FormState, FormData>(placeOrderAction, null)

  const [shippingMethodId, setShippingMethodId] = useState(shippingMethods[0]?.id ?? '')
  const [payBy, setPayBy] = useState(payments[0].value)
  const [note, setNote] = useState<string | null>(cart.giftNoteFa || null)
  const isGift = Boolean(note?.trim())
  const [couponCode, setCouponCode] = useState('')
  const [appliedCoupon, setAppliedCoupon] = useState('')
  const [quote, setQuote] = useState<Quote>(() => ({
    subtotalToman: cart.subtotalToman,
    discountToman: 0,
    shippingToman: 0,
    giftCardToman: 0,
    totalToman: cart.subtotalToman,
    allDigital: cart.lines.every((line) => line.isDigital),
    couponError: null,
  }))

  // Re-price whenever a choice changes. The server owns the arithmetic.
  useEffect(() => {
    let cancelled = false
    void quoteAction({ couponCode: appliedCoupon || undefined, shippingMethodId, gift: isGift })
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
  }, [appliedCoupon, shippingMethodId, isGift])

  // A field stops being wrong once it is changed; the next answer judges it again.
  const [changed, setChanged] = useState<{ after: FormState; names: string[] }>({ after: null, names: [] })
  const fieldError = (name: string) =>
    changed.after === state && changed.names.includes(name) ? undefined : state?.fieldErrors?.[name]
  const needsAddress = !quote.allDigital
  const few = tooFew(cart.lines)

  // After a refusal, the first field that needs attention.
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (state?.fieldErrors) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [state])

  return (
    <form
      ref={form}
      // Checked on the server, which answers in Persian and names every field.
      noValidate
      onChange={(event) => {
        const { name } = event.target as unknown as HTMLInputElement
        if (!state?.fieldErrors?.[name]) return
        setChanged((last) => ({ after: state, names: last.after === state ? [...last.names, name] : [name] }))
      }}
      // Not `action`: React empties the fields after one, also when it was refused.
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        startTransition(() => formAction(data))
      }}
      className="mt-8 grid gap-12 lg:mt-10 lg:grid-cols-[1fr_0.75fr] lg:gap-14"
    >
      <div className="space-y-10">
        <section aria-labelledby="contact-heading">
          <h2 id="contact-heading" className="font-display text-xl text-strong">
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
              <h2 id="address-heading" className="font-display text-xl text-strong">
                آدرس تحویل
              </h2>
              <div className="mt-5 grid max-w-md gap-5">
                <ProvinceCity
                  defaultProvince={defaultAddress?.province}
                  defaultCity={defaultAddress?.city}
                  errors={{ province: fieldError('province'), city: fieldError('city') }}
                />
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
              <h2 id="shipping-heading" className="font-display text-xl text-strong">
                روش ارسال
              </h2>
              {fieldError('shippingMethodId') && (
                <p role="alert" className="mt-2 text-2xs text-danger">
                  {fieldError('shippingMethodId')}
                </p>
              )}
              <ChoiceCards
                name="shippingMethodId"
                label="روش ارسال"
                value={shippingMethodId}
                onChange={setShippingMethodId}
                options={shippingMethods.map((method) => ({
                  value: method.id,
                  titleFa: method.nameFa,
                  textFa: method.descriptionFa,
                  endFa: method.costToman > 0 ? formatToman(method.costToman) : 'در هماهنگی',
                }))}
              />
              <p className="mt-3 max-w-md text-sm">سفارشت توی {formatDays(readyDays)} ارسال می‌شه.</p>
            </section>

            <section aria-labelledby="gift-heading">
              <h2 id="gift-heading" className="font-display text-xl text-strong">
                کارت هدیه
              </h2>
              <div className="mt-4 max-w-md rounded-tile bg-surface px-4.5 py-1">
                <GiftNote note={note} onChange={setNote} priceToman={giftCardToman} error={fieldError('giftNoteFa')} />
              </div>
            </section>
          </>
        )}

        <section aria-labelledby="note-heading">
          <h2 id="note-heading" className="font-display text-xl text-strong">
            توضیح برای ما
          </h2>
          <div className="mt-5 max-w-md">
            <Field label="یادداشت سفارش" name="noteFa" hint="اختیاری. اگه شکلات رنگی برداشتی، رنگ دلخواهت رو همین‌جا بنویس." multiline />
          </div>
        </section>

        <section aria-labelledby="payment-heading">
          <h2 id="payment-heading" className="font-display text-xl text-strong">
            پرداخت
          </h2>
          {payments.length > 1 ? (
            <ChoiceCards name="payBy" label="روش پرداخت" value={payBy} onChange={setPayBy} options={payments} />
          ) : (
            <p className="mt-4 max-w-md text-sm leading-loose">
              <strong className="block text-strong">{payments[0].titleFa}</strong>
              {payments[0].textFa}
            </p>
          )}
        </section>
      </div>

      <aside
        aria-label="خلاصه سفارش"
        className="lg:sticky lg:top-24 lg:h-fit lg:border-s lg:border-line lg:ps-10"
      >
        <h2 className="font-display text-lg text-strong">خلاصه</h2>

        <ul className="mt-5 space-y-3">
          {cart.lines.map((line) => (
            <li key={line.key} className="flex justify-between gap-4 text-sm">
              <Link
                href={`/product/${line.productSlug}`}
                className="text-body transition-colors hover:text-strong"
              >
                {line.productNameFa}
                <span className="ms-2 text-soft">×{toPersianDigits(line.quantity)}</span>
              </Link>
              <span className="shrink-0 text-brand">{formatToman(line.lineTotalToman)}</span>
            </li>
          ))}
        </ul>

        <div className="mt-6 border-t border-line pt-4">
          <label htmlFor="coupon" className="text-sm text-body">
            کد تخفیف
          </label>
          <div className="mt-2 flex gap-2">
            <input
              id="coupon"
              value={couponCode}
              onChange={(event) => setCouponCode(event.target.value)}
              onKeyDown={(event) => {
                // Enter applies the code. It must not place the order.
                if (event.key !== 'Enter') return
                event.preventDefault()
                setAppliedCoupon(couponCode.trim())
              }}
              className="min-h-11 w-full border border-edge bg-surface px-3 text-sm text-strong placeholder:text-soft"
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
            <p role="alert" className="mt-2 text-2xs text-danger">
              {quote.couponError}
            </p>
          )}
          {appliedCoupon && !quote.couponError && quote.discountToman > 0 && (
            <p className="mt-2 text-2xs text-ok">کد تخفیف اعمال شد.</p>
          )}
        </div>

        <dl className="mt-6 space-y-2 border-t border-line pt-4 text-sm">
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
          {!quote.allDigital && isGift && (
            <Row label="کارت هدیه" value={quote.giftCardToman > 0 ? formatToman(quote.giftCardToman) : 'رایگان'} />
          )}
        </dl>

        <div className="mt-4 flex items-baseline justify-between border-t border-line pt-4">
          <span className="text-sm text-body">مبلغ قابل پرداخت</span>
          <span aria-live="polite" className="font-display text-2xl text-brand">{formatToman(quote.totalToman)}</span>
        </div>

        {state && (
          <p role="alert" className="mt-4 text-2xs leading-loose text-danger">
            {state.message}
          </p>
        )}

        {few ? (
          <div className="mt-6 border-s-2 border-danger ps-4">
            <p role="alert" className="text-sm leading-loose text-danger">{few}</p>
            <ButtonLink href="/cart" variant="secondary" className="mt-4">
              برگشت به سبد
            </ButtonLink>
          </div>
        ) : needsSignIn ? (
          <div className="mt-6 border-s-2 border-brand ps-4">
            <p className="text-sm leading-loose text-body">{needsSignIn}</p>
            <ButtonLink href="/sign-in?next=/checkout" size="lg" className="mt-4 w-full">
              ورود به حساب
            </ButtonLink>
          </div>
        ) : (
          <Button type="submit" variant="buy" size="lg" loading={pending} className="mt-6 w-full">
            ثبت سفارش
          </Button>
        )}

        <p className="mt-3 text-2xs leading-loose text-soft">
          {READY_PAID_FA} فقط سفارش اختصاصی بعد از هماهنگی پرداخت می‌شه.
        </p>
      </aside>
    </form>
  )
}

function Row({ label, value, tone }: { label: string; value: string; tone?: 'leaf' }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-body">{label}</dt>
      <dd className={tone === 'leaf' ? 'text-ok' : 'text-strong'}>{value}</dd>
    </div>
  )
}
