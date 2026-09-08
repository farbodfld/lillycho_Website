'use client'

/**
 * Checkout, which is not a payment flow.
 *
 * The brand takes orders in a DM and takes payment only after everything is
 * agreed. So this page collects the few details needed to start that
 * conversation, builds the Persian order message, posts it to the stub API for
 * the record, and hands the customer a one-tap send to WhatsApp or Telegram
 * with the same text already written.
 */

import { useState } from 'react'
import Link from 'next/link'
import { useCart } from '@/context/CartContext'
import { formatToman } from '@/lib/format'
import { buildCartSummary, handoffLinks } from '@/lib/order'
import { orderPolicy } from '@/data/site'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'

type Status = 'editing' | 'sending' | 'ready' | 'error'

export function Checkout() {
  const { lines, subtotalToman, ready, clear } = useCart()
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [instagram, setInstagram] = useState('')
  const [status, setStatus] = useState<Status>('editing')
  const [summary, setSummary] = useState('')
  const [reference, setReference] = useState('')
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({})

  const validate = () => {
    const next: typeof errors = {}
    if (!name.trim()) next.name = 'اسمت رو بنویس تا بدونیم با کی حرف می‌زنیم.'
    // Iranian mobile numbers, with Persian digits accepted.
    const normalised = phone.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).trim()
    if (!normalised) next.phone = 'یه شماره بذار که بتونیم هماهنگ کنیم.'
    else if (!/^09\d{9}$/.test(normalised)) next.phone = 'شماره موبایل باید با ۰۹ شروع بشه و ۱۱ رقم باشه.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!validate()) return

    const text = buildCartSummary(lines, subtotalToman, { name, phone, instagram })
    setSummary(text)
    setStatus('sending')

    try {
      const res = await fetch('/api/order', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ kind: 'cart', summary: text, contact: { name, phone, instagram } }),
      })
      const data = (await res.json()) as { ok: boolean; reference?: string }
      setReference(data.reference ?? '')
      setStatus('ready')
    } catch {
      // The hand-off is what actually matters, so a failed log must not block it.
      setStatus('ready')
    }
  }

  if (ready && lines.length === 0 && status === 'editing') {
    return (
      <div className="px-6 pt-16 pb-24 sm:px-10">
        <div className="mx-auto max-w-2xl border-y border-lilac/15 py-20 text-center">
          <h1 className="font-display text-3xl text-cream">هنوز چیزی توی سبد نیست</h1>
          <p className="mt-4 text-base text-mauve">اول یه چیزی انتخاب کن، بعد اینجا ادامه بده.</p>
          <ButtonLink href="/category/chocolates" className="mt-8">
            دیدن شکلات‌ها
          </ButtonLink>
        </div>
      </div>
    )
  }

  if (status === 'ready') {
    const links = handoffLinks(summary)
    return (
      <div className="px-6 pt-16 pb-24 sm:px-10">
        <div className="mx-auto max-w-2xl">
          <h1 className="font-display text-3xl text-cream md:text-4xl">
            سفارشت آماده‌ی ارساله 💜
          </h1>
          <p className="mt-4 text-base leading-loose text-mauve">
            یکی از دکمه‌های زیر رو بزن؛ متن سفارش از قبل نوشته شده و فقط باید بفرستیش. بعدش با هم
            جزئیات و هزینه ارسال رو نهایی می‌کنیم.
          </p>
          {reference && (
            <p className="mt-3 text-sm text-lilac">
              شماره پیگیری: <span dir="ltr" className="text-gold">{reference}</span>
            </p>
          )}

          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href={links.whatsapp} size="lg" target="_blank" rel="noopener noreferrer">
              ارسال در واتساپ
            </ButtonLink>
            <ButtonLink
              href={links.telegram}
              size="lg"
              variant="secondary"
              target="_blank"
              rel="noopener noreferrer"
            >
              ارسال در تلگرام
            </ButtonLink>
          </div>

          <details className="mt-10 border-t border-lilac/15 pt-6">
            <summary className="min-h-11 cursor-pointer text-sm text-lilac">
              دیدن متن سفارش
            </summary>
            <pre className="mt-4 overflow-x-auto bg-plum/60 p-5 text-sm leading-loose whitespace-pre-wrap text-mauve">
              {summary}
            </pre>
          </details>

          <button
            type="button"
            onClick={clear}
            className="mt-8 inline-flex min-h-11 items-center text-sm text-lilac underline underline-offset-4 transition-colors hover:text-cream"
          >
            خالی کردن سبد
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="px-6 pt-16 pb-24 sm:px-10">
      <div className="mx-auto grid max-w-5xl gap-14 lg:grid-cols-[1fr_0.8fr]">
        <div>
          <h1 className="font-display text-4xl text-cream md:text-5xl">ثبت سفارش</h1>
          <p className="mt-4 max-w-lg text-base leading-loose text-mauve">
            پرداخت آنلاین نداریم و لازم هم نیست. اطلاعات تماست رو بذار، سفارش رو برامون بفرست، و
            بقیه‌ش رو با هم هماهنگ می‌کنیم.
          </p>

          <form onSubmit={submit} noValidate className="mt-10 max-w-md space-y-6">
            <Field
              label="نام"
              value={name}
              onChange={setName}
              error={errors.name}
              autoComplete="name"
              required
            />
            <Field
              label="شماره تماس"
              value={phone}
              onChange={setPhone}
              error={errors.phone}
              hint="مثلاً ۰۹۱۲۳۴۵۶۷۸۹"
              inputMode="tel"
              autoComplete="tel"
              required
            />
            <Field
              label="آیدی اینستاگرام"
              value={instagram}
              onChange={setInstagram}
              hint="اختیاری، ولی پیگیری رو راحت‌تر می‌کنه."
            />

            <Button type="submit" size="lg" loading={status === 'sending'}>
              آماده‌سازی سفارش
            </Button>
          </form>
        </div>

        <aside aria-label="خلاصه سفارش" className="lg:border-s lg:border-lilac/15 lg:ps-10">
          <h2 className="font-display text-xl text-cream">خلاصه</h2>
          <ul className="mt-6 space-y-4">
            {lines.map((line) => (
              <li key={line.key} className="flex justify-between gap-4 text-sm">
                <Link
                  href={`/product/${line.product.slug}`}
                  className="text-mauve transition-colors hover:text-cream"
                >
                  {line.product.nameFa}
                  <span className="ms-2 text-lilac">×{line.quantity}</span>
                </Link>
                <span className="shrink-0 text-gold">{formatToman(line.lineTotalToman)}</span>
              </li>
            ))}
          </ul>

          <div className="mt-6 flex justify-between border-t border-lilac/15 pt-4">
            <span className="text-sm text-mauve">جمع کل</span>
            <span className="font-display text-xl text-gold">{formatToman(subtotalToman)}</span>
          </div>

          <dl className="mt-10 space-y-5">
            {orderPolicy.slice(0, 3).map((item) => (
              <div key={item.titleFa}>
                <dt className="text-2xs text-gold">{item.titleFa}</dt>
                <dd className="mt-1 text-2xs leading-loose text-lilac">{item.bodyFa}</dd>
              </div>
            ))}
          </dl>
        </aside>
      </div>
    </div>
  )
}
