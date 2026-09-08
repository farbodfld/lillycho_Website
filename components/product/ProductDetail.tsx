'use client'

/**
 * Product detail: gallery, options, price, and the add-to-cart path.
 *
 * Several chocolates come in sizes and chocolate types that price differently
 * on the source shop. The site shows the range honestly («از …») and carries
 * the chosen options through to the order message, rather than inventing a
 * single price or pretending the options do not exist.
 *
 * Out-of-stock products keep this whole page and swap the action for «خبرم کن».
 */

import { useState } from 'react'
import Image from 'next/image'
import { contact } from '@/data/site'
import { ProductImage } from '@/components/ProductImage'
import type { Product } from '@/data/products'
import { formatToman, toPersianDigits } from '@/lib/format'
import { useCart, type SelectedOptions } from '@/context/CartContext'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/cn'

export function ProductDetail({ product }: { product: Product }) {
  const { add } = useCart()
  const [activeImage, setActiveImage] = useState(0)
  const [quantity, setQuantity] = useState(1)
  const [selected, setSelected] = useState<SelectedOptions>(() =>
    Object.fromEntries((product.options ?? []).map((group) => [group.label, group.values[0]])),
  )

  const hasRange = Boolean(product.priceMaxToman && product.priceMaxToman > product.priceToman)

  return (
    <div className="mt-6 grid gap-12 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
      <div>
        <ProductImage
          product={product}
          index={activeImage}
          priority
          sizes="(max-width: 1024px) 92vw, 560px"
          className="facet-lg aspect-square"
          imageClassName="p-10"
        />

        {product.images.length > 1 && (
          <ul className="mt-4 flex flex-wrap gap-3" aria-label="تصویرهای محصول">
            {product.images.map((image, i) => (
              <li key={image}>
                <button
                  type="button"
                  onClick={() => setActiveImage(i)}
                  aria-current={i === activeImage ? 'true' : undefined}
                  aria-label={`تصویر ${toPersianDigits(i + 1)} از ${product.nameFa}`}
                  className={cn(
                    'relative size-16 overflow-hidden border transition-colors',
                    i === activeImage
                      ? 'border-gold'
                      : 'border-lilac/25 hover:border-lilac/60',
                  )}
                >
                  <Image
                    src={image}
                    alt=""
                    fill
                    sizes="64px"
                    className="bg-cream object-contain p-1 mix-blend-multiply"
                  />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h1 className="font-display text-3xl leading-tight text-cream md:text-4xl">
          {product.nameFa}
        </h1>

        <p className="mt-4 font-display text-2xl text-gold">
          {hasRange ? 'از ' : ''}
          {formatToman(product.priceToman)}
        </p>
        {hasRange && (
          <p className="mt-1.5 text-2xs text-lilac">
            قیمت نهایی بسته به اندازه و نوع، موقع هماهنگی سفارش مشخص می‌شه.
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-4 text-sm">
          <span className={product.inStock ? 'text-leaf' : 'text-mauve'}>
            {product.inStock ? 'موجود' : 'ناموجود'}
          </span>
          {product.pieceCount && (
            <span className="text-lilac">{toPersianDigits(product.pieceCount)} عددی</span>
          )}
        </div>

        {product.options?.map((group) => (
          <fieldset key={group.label} className="mt-7">
            <legend className="text-sm text-mauve">{group.label}</legend>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {group.values.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setSelected((s) => ({ ...s, [group.label]: value }))}
                  aria-pressed={selected[group.label] === value}
                  className={cn(
                    'inline-flex min-h-11 items-center border px-4 text-sm transition-colors',
                    selected[group.label] === value
                      ? 'border-gold text-gold'
                      : 'border-lilac/30 text-mauve hover:border-lilac/70 hover:text-cream',
                  )}
                >
                  {value}
                </button>
              ))}
            </div>
          </fieldset>
        ))}

        {product.inStock ? (
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <div className="flex items-center border border-lilac/30">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                disabled={quantity <= 1}
                className="inline-flex size-12 items-center justify-center text-mauve transition-colors hover:text-cream disabled:opacity-40"
                aria-label="کم کردن تعداد"
              >
                −
              </button>
              <span className="min-w-10 text-center text-base text-cream" aria-live="polite">
                {toPersianDigits(quantity)}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => q + 1)}
                className="inline-flex size-12 items-center justify-center text-mauve transition-colors hover:text-cream"
                aria-label="اضافه کردن تعداد"
              >
                +
              </button>
            </div>

            <Button
              size="lg"
              onClick={() =>
                add(product.slug, quantity, product.options ? selected : undefined)
              }
            >
              افزودن به سبد خرید
            </Button>
          </div>
        ) : (
          <div className="mt-9">
            <Button
              size="lg"
              variant="secondary"
              onClick={() => {
                const text = `سلام! کِی ${product.nameFa} دوباره موجود می‌شه؟ 💜`
                window.open(`${contact.whatsapp.url}?text=${encodeURIComponent(text)}`, '_blank', 'noopener')
              }}
            >
              خبرم کن
            </Button>
            <p className="mt-3 max-w-sm text-2xs leading-loose text-lilac">
              این طعم فعلاً تموم شده. پیامت رو می‌فرستی، بچ بعدی که آماده شد خبرت می‌کنیم.
            </p>
          </div>
        )}

        <div className="mt-10 flex flex-wrap items-center gap-4 border-t border-lilac/15 pt-6 text-sm">
          <span className="text-lilac">این رو بفرست برای</span>
          <a
            href={`${contact.whatsapp.url}?text=${encodeURIComponent(product.nameFa)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center text-mauve underline underline-offset-4 transition-colors hover:text-cream"
          >
            واتساپ
          </a>
          <a
            href={contact.instagram.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center text-mauve underline underline-offset-4 transition-colors hover:text-cream"
          >
            اینستاگرام
          </a>
        </div>

        {product.descriptionHtml && (
          <div
            className="prose-fa mt-10 max-w-none text-base leading-loose text-mauve"
            /* Sanitised at scrape time to a small tag subset — see scripts/scrape.ts. */
            dangerouslySetInnerHTML={{ __html: product.descriptionHtml }}
          />
        )}
      </div>
    </div>
  )
}
