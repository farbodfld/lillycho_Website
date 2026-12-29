'use client'

import Image from 'next/image'
import Link from 'next/link'
import { READY_PAID_FA } from '@/data/site'
import { useCart } from '@/context/CartContext'
import { tooFew } from '@/lib/cart-view'
import { formatToman, toPersianDigits } from '@/lib/format'
import { ButtonLink } from '@/components/ui/Button'

export function CartPage() {
  const { lines, subtotalToman, setQuantity, remove, ready } = useCart()
  const few = tooFew(lines)

  if (!ready) {
    // Skeleton rather than a flash of "empty" before the cart is read.
    return (
      <div className="px-6 pt-16 pb-24 sm:px-10">
        <div className="mx-auto max-w-4xl">
          <div className="h-10 w-48 animate-pulse rounded-2xl bg-line" />
          <div className="mt-10 space-y-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-28 animate-pulse rounded-2xl bg-line" />
            ))}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="px-6 pt-16 pb-24 sm:px-10">
      <div className="mx-auto max-w-4xl">
        <h1 className="font-display text-4xl text-strong md:text-5xl">سبد خرید</h1>

        {lines.length === 0 ? (
          <div className="mt-16 border-y border-line py-20 text-center">
            <p className="text-lg text-body">سبدت خالیه.</p>
            <p className="mt-3 text-sm text-soft">
              کریستال‌ها و شکلات‌ها منتظرتن. یا اگه چیز خاصی می‌خوای، سفارش اختصاصی بده.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <ButtonLink href="/products">دیدن محصولات</ButtonLink>
              <ButtonLink href="/custom-order" variant="secondary">
                سفارش اختصاصی
              </ButtonLink>
            </div>
          </div>
        ) : (
          <>
            <ul className="mt-10 divide-y divide-line border-y border-line">
              {lines.map((line) => (
                <li key={line.key} className="flex gap-5 py-6">
                  <Link
                    href={`/product/${line.productSlug}`}
                    className="relative size-24 shrink-0 overflow-hidden rounded-xl bg-surface sm:size-28"
                  >
                    {line.imageUrl && (
                      <Image
                        src={line.imageUrl}
                        alt={line.productNameFa}
                        fill
                        sizes="112px"
                        className="object-contain p-2"
                      />
                    )}
                  </Link>

                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/product/${line.productSlug}`}
                      className="text-base text-strong transition-colors hover:text-brand"
                    >
                      {line.productNameFa}
                    </Link>
                    {line.options && (
                      <p className="mt-1 text-2xs text-soft">
                        {Object.entries(line.options)
                          .map(([label, value]) => `${label}: ${value}`)
                          .join('، ')}
                      </p>
                    )}
                    <p className="mt-2 text-base text-brand">{formatToman(line.lineTotalToman)}</p>

                    <div className="mt-3 flex items-center gap-3">
                      <div className="flex items-center rounded-full border border-edge">
                        <button
                          type="button"
                          onClick={() => setQuantity(line.key, line.quantity - 1)}
                          className="inline-flex size-11 items-center justify-center text-body transition-colors hover:text-strong"
                          aria-label={`کم کردن تعداد ${line.productNameFa}`}
                        >
                          −
                        </button>
                        <span className="min-w-9 text-center text-sm text-strong" aria-live="polite">
                          {toPersianDigits(line.quantity)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setQuantity(line.key, line.quantity + 1)}
                          className="inline-flex size-11 items-center justify-center text-body transition-colors hover:text-strong"
                          aria-label={`اضافه کردن تعداد ${line.productNameFa}`}
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => remove(line.key)}
                        className="inline-flex min-h-11 items-center px-2 text-2xs text-soft underline underline-offset-4 transition-colors hover:text-danger"
                      >
                        حذف
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-8 flex flex-wrap items-end justify-between gap-6">
              <p className="max-w-sm text-2xs leading-loose text-soft">
                {READY_PAID_FA} هزینه ارسال جداست و بر عهده‌ی خودته.
              </p>
              <div className="text-end">
                <p className="text-sm text-body">جمع کل</p>
                <p className="font-display mt-1 text-3xl text-brand">{formatToman(subtotalToman)}</p>
                {few ? (
                  <p role="alert" className="mt-5 max-w-sm text-sm leading-loose text-danger">
                    {few}
                  </p>
                ) : (
                  <ButtonLink href="/checkout" variant="buy" size="lg" className="mt-5">
                    ادامه‌ی سفارش
                  </ButtonLink>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
