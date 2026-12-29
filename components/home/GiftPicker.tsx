'use client'

import Link from 'next/link'
import { useState } from 'react'
import type { Product } from '@/lib/catalog-types'
import { formatPrice } from '@/lib/format'
import { ProductImage } from '@/components/ProductImage'

interface Gift {
  id: string
  nameFa: string
  lineFa: string
  slug: string
  product: Pick<Product, 'nameFa' | 'accent' | 'inStock' | 'photos' | 'priceToman' | 'priceMaxToman'>
}

/** An occasion, and the gift the brand suggests for it. Both come from the panel. */
export function GiftPicker({ occasions }: { occasions: Gift[] }) {
  const [chosen, setChosen] = useState(occasions[0]?.id)
  if (!occasions.length) return null

  return (
    <section id="gifts" aria-labelledby="gifts-heading" className="later on-dark mt-14 lg:mt-24">
      <div className="wrap arrive py-11 lg:flex lg:items-center lg:gap-12 lg:py-18">
        <div className="lg:flex-1">
          <h2 id="gifts-heading" className="section-title">
            هدیه برای چه مناسبتیه؟
          </h2>
          {/* Without scripts the buttons cannot switch, so every gift is shown. */}
          <noscript>
            <style>{'.gift-choice{display:none!important}.gift{display:flex!important;margin-top:1rem}'}</style>
          </noscript>
          <div role="group" aria-label="مناسبت" className="gift-choice mt-4 flex flex-wrap gap-2 lg:mt-5.5 lg:gap-2.5">
            {occasions.map((occasion) => (
              <button
                key={occasion.id}
                type="button"
                aria-pressed={chosen === occasion.id}
                onClick={() => setChosen(occasion.id)}
                className="min-h-11 min-w-11 rounded-full border border-edge px-4.5 text-sm font-semibold text-strong transition-colors hover:bg-surface aria-pressed:border-gold aria-pressed:bg-gold aria-pressed:text-plum lg:min-h-12.5 lg:px-6 lg:text-[1.0625rem] lg:font-bold"
              >
                {occasion.nameFa}
              </button>
            ))}
          </div>
        </div>

        <div aria-live="polite" className="mt-5 lg:mt-0 lg:flex-[1.18]">
          {occasions.map(({ id, nameFa, lineFa, slug, product }) => (
            <Link
              key={id}
              href={`/product/${slug}`}
              data-off={chosen !== id || undefined}
              className="gift flex items-center gap-3.5 rounded-tile bg-[#f3e3f7] p-3.5 text-plum transition-colors hover:bg-white lg:gap-5 lg:rounded-[1.875rem] lg:px-7 lg:py-5 data-off:hidden"
            >
              <ProductImage
                product={product}
                alt=""
                sizes="(max-width: 1024px) 128px, 260px"
                className="size-32 shrink-0 bg-transparent! lg:size-65"
              />
              <span>
                <span className="sr-only">{nameFa}: </span>
                <span className="block text-[1.0625rem] leading-relaxed font-bold lg:font-display lg:text-[1.625rem]">
                  {product.nameFa}
                </span>
                {lineFa && <span className="mt-0.5 block text-sm lg:mt-1.5 lg:text-base">{lineFa}</span>}
                <span className="mt-1.5 block text-sm font-bold text-violet lg:mt-2.5 lg:text-base">
                  {formatPrice(product.priceToman, product.priceMaxToman)}
                </span>
              </span>
            </Link>
          ))}
          <p className="mt-4 text-sm lg:mt-5 lg:text-base">
            متن کارت هدیه رو موقع سفارش بنویس، ما می‌ذاریمش توی جعبه.
          </p>
        </div>
      </div>
    </section>
  )
}
