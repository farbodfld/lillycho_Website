'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useCart } from '@/context/CartContext'
import { formatToman, toPersianDigits } from '@/lib/format'
import { ButtonLink } from '@/components/ui/Button'

export function CartPage() {
  const { lines, subtotalToman, setQuantity, remove, ready } = useCart()

  if (!ready) {
    // Skeleton rather than a flash of "empty" before localStorage is read.
    return (
      <div className="px-6 pt-16 pb-24 sm:px-10">
        <div className="mx-auto max-w-4xl">
          <div className="h-10 w-48 animate-pulse bg-plum" />
          <div className="mt-10 space-y-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-28 animate-pulse bg-plum/70" />
            ))}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="px-6 pt-16 pb-24 sm:px-10">
      <div className="mx-auto max-w-4xl">
        <h1 className="font-display text-4xl text-cream md:text-5xl">سبد خرید</h1>

        {lines.length === 0 ? (
          <div className="mt-16 border-y border-lilac/15 py-20 text-center">
            <p className="text-lg text-mauve">سبدت خالیه.</p>
            <p className="mt-3 text-sm text-lilac">
              کریستال‌ها و شکلات‌ها منتظرتن. یا اگه چیز خاصی می‌خوای، سفارش اختصاصی بده.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <ButtonLink href="/category/crystals">دیدن کریستال‌ها</ButtonLink>
              <ButtonLink href="/custom-order" variant="secondary">
                سفارش اختصاصی
              </ButtonLink>
            </div>
          </div>
        ) : (
          <>
            <ul className="mt-10 divide-y divide-lilac/15 border-y border-lilac/15">
              {lines.map((line) => (
                <li key={line.key} className="flex gap-5 py-6">
                  <Link
                    href={`/product/${line.product.slug}`}
                    className="relative size-24 shrink-0 overflow-hidden bg-plum/60 sm:size-28"
                  >
                    {line.product.images[0] && (
                      <Image
                        src={line.product.images[0]}
                        alt={line.product.nameFa}
                        fill
                        sizes="112px"
                        className="object-contain p-2"
                      />
                    )}
                  </Link>

                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/product/${line.product.slug}`}
                      className="text-base text-cream transition-colors hover:text-gold"
                    >
                      {line.product.nameFa}
                    </Link>
                    {line.options && (
                      <p className="mt-1 text-2xs text-lilac">
                        {Object.entries(line.options)
                          .map(([label, value]) => `${label}: ${value}`)
                          .join('، ')}
                      </p>
                    )}
                    <p className="mt-2 text-base text-gold">{formatToman(line.lineTotalToman)}</p>

                    <div className="mt-3 flex items-center gap-3">
                      <div className="flex items-center border border-lilac/30">
                        <button
                          type="button"
                          onClick={() => setQuantity(line.key, line.quantity - 1)}
                          className="inline-flex size-11 items-center justify-center text-mauve transition-colors hover:text-cream"
                          aria-label={`کم کردن تعداد ${line.product.nameFa}`}
                        >
                          −
                        </button>
                        <span className="min-w-9 text-center text-sm text-cream" aria-live="polite">
                          {toPersianDigits(line.quantity)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setQuantity(line.key, line.quantity + 1)}
                          className="inline-flex size-11 items-center justify-center text-mauve transition-colors hover:text-cream"
                          aria-label={`اضافه کردن تعداد ${line.product.nameFa}`}
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => remove(line.key)}
                        className="inline-flex min-h-11 items-center px-2 text-2xs text-lilac underline underline-offset-4 transition-colors hover:text-ruby"
                      >
                        حذف
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-8 flex flex-wrap items-end justify-between gap-6">
              <p className="max-w-sm text-2xs leading-loose text-lilac">
                هزینه ارسال جداگانه و بعد از هماهنگی محاسبه می‌شه. هیچ پرداختی قبل از هماهنگی
                کامل انجام نمی‌شه.
              </p>
              <div className="text-end">
                <p className="text-sm text-mauve">جمع کل</p>
                <p className="font-display mt-1 text-3xl text-gold">{formatToman(subtotalToman)}</p>
                <ButtonLink href="/checkout" size="lg" className="mt-5">
                  ادامه‌ی سفارش
                </ButtonLink>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
