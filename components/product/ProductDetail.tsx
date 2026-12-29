'use client'

import { useState } from 'react'
import { useCart } from '@/context/CartContext'
import type { Product } from '@/lib/catalog-types'
import { firstQuantity } from '@/lib/cart-view'
import { formatDays, formatToman, toPersianDigits, type DayRange } from '@/lib/format'
import { firstChoice, variantFor } from '@/lib/options'
import { useCount } from '@/lib/useCount'
import { Button } from '@/components/ui/Button'
import { Gallery } from '@/components/product/Gallery'
import { GiftNote } from '@/components/product/GiftNote'
import { OptionGroups } from '@/components/product/OptionGroups'
import { StockAlertButton } from '@/components/product/StockAlertButton'

/**
 * A product and everything needed to buy it: photo, name, price, options, buy
 * button, then delivery and the gift card. The long text comes after, as
 * `children`.
 *
 * Price, stock and the buy button all belong to the variant that is chosen. The
 * first one is the cheapest that can be had now.
 *
 * On a phone the buy button stays at the bottom of the screen. In the document
 * it comes right after the options, which is where the keyboard finds it.
 */
export function ProductDetail({
  product,
  readyDays,
  carriers,
  giftCardToman,
  children,
}: {
  product: Product
  readyDays: DayRange
  carriers: { nameFa: string; descriptionFa: string | null }[]
  giftCardToman: number
  children: React.ReactNode
}) {
  const { add, error, giftNoteFa, setGiftNote, lines } = useCart()
  useCount('product.view', product.slug)
  const variants = product.variants ?? []
  const [choice, setChoice] = useState(() => firstChoice(variants))
  const [quantity, setQuantity] = useState(0)
  // Until it is touched here, whatever the cart remembers.
  const [typed, setTyped] = useState<string | null | undefined>()
  const [adding, setAdding] = useState(false)
  const [giftError, setGiftError] = useState<string>()

  const variant = variantFor(variants, choice)
  const stock = variant?.stock ?? 0
  const available = stock > 0 && product.inStock
  // What is already in the cart counts towards the smallest order.
  const least = Math.min(firstQuantity(lines, product), Math.max(stock, 1))
  const wanted = Math.min(Math.max(quantity, least), Math.max(stock, 1))
  const note = typed === undefined ? giftNoteFa || null : typed

  const keepNote = async (next = note) => {
    if ((next ?? '').trim() === giftNoteFa) return
    setGiftError((await setGiftNote(next ?? '')) ?? undefined)
  }

  const buy = async () => {
    if (!variant) return
    setAdding(true)
    await keepNote()
    await add(variant.id, wanted)
    setAdding(false)
  }

  return (
    <div className="lg:mt-3 lg:grid lg:grid-cols-[1.05fr_1fr] lg:gap-16">
      <div className="lg:sticky lg:top-26 lg:self-start">
        <Gallery product={product} />
      </div>

      <div className="px-0.5 pt-6 lg:px-0 lg:pt-2">
        <h1 className="font-display text-[1.875rem] leading-[1.4] text-strong lg:text-4xl">{product.nameFa}</h1>

        <p className="mt-2.5 flex flex-wrap items-baseline gap-x-3">
          <strong aria-live="polite" className="text-2xl font-bold text-brand lg:text-[1.75rem]">
            {formatToman(variant?.priceToman ?? product.priceToman)}
          </strong>
          <span className={available ? 'text-sm font-semibold text-ok' : 'text-sm font-semibold text-body'}>
            {available ? 'موجود' : 'ناموجود'}
          </span>
          {available && stock <= 3 && !product.isDigital && (
            <span className="text-sm text-warn">فقط {toPersianDigits(stock)} تا مونده</span>
          )}
          {product.pieceCount && <span className="text-sm text-soft">{toPersianDigits(product.pieceCount)} عددی</span>}
        </p>
        {product.minQuantity > 1 && <p className="mt-2 text-sm">حداقل سفارش: {toPersianDigits(product.minQuantity)} عدد</p>}

        {product.options && (
          <OptionGroups groups={product.options} variants={variants} choice={choice} onChange={setChoice} name="detail" />
        )}
        {Object.values(choice).includes('رنگی') && (
          <p className="mt-3 text-sm">رنگ دلخواهت رو موقع ثبت سفارش توی یادداشت بنویس.</p>
        )}

        {available ? (
          <div className="buy-bar max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-30 max-lg:bg-plum max-lg:px-4 max-lg:pt-3 max-lg:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-lg:text-white max-lg:[--ring:var(--color-gold)] lg:mt-8">
            {error && (
              <p role="alert" className="mb-2 text-sm max-lg:text-[#ffa3aa] lg:text-danger">
                {error}
              </p>
            )}
            <div className="flex items-center gap-3">
              {!product.isDigital && (
                <div role="group" aria-label="تعداد" className="flex items-center rounded-full border border-[#b98fc4] lg:border-edge">
                  <button type="button" onClick={() => setQuantity(wanted + 1)} disabled={wanted >= stock} aria-label="بیشتر" className={STEP}>
                    +
                  </button>
                  <span aria-live="polite" className="min-w-5 text-center font-bold">
                    {toPersianDigits(wanted)}
                  </span>
                  <button type="button" onClick={() => setQuantity(wanted - 1)} disabled={wanted <= least} aria-label="کمتر" className={STEP}>
                    −
                  </button>
                </div>
              )}
              <Button variant="buy" size="lg" loading={adding} onClick={() => void buy()} className="flex-1 lg:max-w-xs">
                افزودن به سبد
              </Button>
            </div>
          </div>
        ) : (
          variant && <StockAlertButton key={variant.id} variantId={variant.id} productNameFa={product.nameFa} />
        )}

        {!product.isDigital && (
          <div className="mt-6.5 rounded-tile bg-surface px-4.5 py-1.5 lg:mt-8 lg:px-6">
            <div className="flex items-start gap-3.5 py-3.5">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden className="mt-0.5 shrink-0 text-brand">
                <path d="M3 7h11v10H3zM14 10h4l3 3v4h-7z" />
                <circle cx="7" cy="18" r="1.8" />
                <circle cx="17.5" cy="18" r="1.8" />
              </svg>
              <div className="leading-relaxed">
                <strong className="font-bold text-strong">ارسال {formatDays(readyDays)}</strong>
                {carriers.map((carrier) => (
                  <p key={carrier.nameFa} className="text-sm">
                    {carrier.nameFa}
                    {carrier.descriptionFa && `: ${carrier.descriptionFa}`}
                  </p>
                ))}
              </div>
            </div>
            {available && (
              <div className="border-t border-line">
                <GiftNote
                  note={note}
                  onChange={(next) => {
                    setTyped(next)
                    if (next === null) void keepNote(null)
                  }}
                  onLeave={() => void keepNote()}
                  priceToman={giftCardToman}
                  error={giftError}
                />
              </div>
            )}
          </div>
        )}

        {children}
      </div>
    </div>
  )
}

const STEP = 'inline-flex h-12.5 w-11 items-center justify-center text-[1.375rem] disabled:opacity-40'
