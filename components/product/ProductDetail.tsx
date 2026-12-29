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

import { useMemo, useState } from 'react'
import Image from 'next/image'
import { contact } from '@/data/site'
import { ProductImage } from '@/components/ProductImage'
import type { Product } from '@/lib/catalog-types'
import { formatToman, toPersianDigits } from '@/lib/format'
import { useCart } from '@/context/CartContext'
import { Button } from '@/components/ui/Button'
import { OptionGroups } from '@/components/product/OptionGroups'
import { StockAlertButton } from '@/components/product/StockAlertButton'
import { firstChoice } from '@/lib/options'
import { cn } from '@/lib/cn'

export function ProductDetail({ product }: { product: Product }) {
  const { add, error } = useCart()
  const [activeImage, setActiveImage] = useState(0)
  const [quantity, setQuantity] = useState(1)
  const [selected, setSelected] = useState<Record<string, string>>(() =>
    firstChoice(product.variants ?? []),
  )

  /**
   * The variant the current selection names. Everything the buyer is shown —
   * price, availability, the add button — comes from this rather than from the
   * product's headline figures, so picking «بزرگ» changes what they actually see.
   */
  const variant = useMemo(() => {
    const variants = product.variants ?? []
    if (!product.options?.length) return variants.find((v) => v.isDefault) ?? variants[0]
    return variants.find((candidate) =>
      Object.entries(selected).every(([label, value]) => candidate.options[label] === value),
    )
  }, [product.variants, product.options, selected])

  const priceToman = variant?.priceToman ?? product.priceToman
  const stock = variant?.stock ?? 0
  const available = Boolean(variant) && stock > 0
  // Only show a range while nothing narrows it down to one variant.
  const hasRange =
    !variant && Boolean(product.priceMaxToman && product.priceMaxToman > product.priceToman)

  return (
    <div className="mt-6 grid gap-12 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
      <div>
        <ProductImage
          product={product}
          index={activeImage}
          priority
          sizes="(max-width: 1024px) 92vw, 560px"
          className="aspect-square"
        />

        {product.photos.length > 1 && (
          <ul className="mt-4 flex flex-wrap gap-3" aria-label="تصویرهای محصول">
            {product.photos.map((photo, i) => (
              <li key={photo.url}>
                <button
                  type="button"
                  onClick={() => setActiveImage(i)}
                  aria-current={i === activeImage ? 'true' : undefined}
                  aria-label={`تصویر ${toPersianDigits(i + 1)} از ${product.nameFa}`}
                  className={cn(
                    'relative block size-16 overflow-hidden rounded-xl border-2 bg-surface transition-colors',
                    i === activeImage ? 'border-violet' : 'border-line hover:border-edge',
                  )}
                >
                  <Image src={photo.url} alt="" fill sizes="64px" className={photo.onTile ? 'object-contain' : 'object-cover'} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h1 className="font-display text-3xl leading-tight text-strong md:text-4xl">
          {product.nameFa}
        </h1>

        <p className="mt-4 font-display text-2xl text-brand">
          {hasRange ? 'از ' : ''}
          {formatToman(priceToman)}
        </p>
        {hasRange && (
          <p className="mt-1.5 text-2xs text-soft">
            قیمت با اندازه و نوعی که انتخاب می‌کنی مشخص می‌شه.
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-4 text-sm">
          <span className={available ? 'text-ok' : 'text-body'}>
            {available ? 'موجود' : 'ناموجود'}
          </span>
          {available && stock <= 3 && (
            <span className="text-warn">
              فقط {toPersianDigits(stock)} تا مونده
            </span>
          )}
          {product.pieceCount && (
            <span className="text-soft">{toPersianDigits(product.pieceCount)} عددی</span>
          )}
        </div>

        {product.options && (
          <OptionGroups
            groups={product.options}
            variants={product.variants ?? []}
            choice={selected}
            onChange={setSelected}
            name="detail"
          />
        )}

        {available ? (
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <div className="flex items-center rounded-full border border-edge">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                disabled={quantity <= 1}
                className="inline-flex size-12 items-center justify-center text-body transition-colors hover:text-strong disabled:opacity-40"
                aria-label="کم کردن تعداد"
              >
                −
              </button>
              <span className="min-w-10 text-center text-base text-strong" aria-live="polite">
                {toPersianDigits(quantity)}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(stock, q + 1))}
                disabled={quantity >= stock}
                className="inline-flex size-12 items-center justify-center text-body transition-colors hover:text-strong disabled:opacity-40"
                aria-label="اضافه کردن تعداد"
              >
                +
              </button>
            </div>

            <Button variant="buy" size="lg" onClick={() => variant && void add(variant.id, quantity)}>
              افزودن به سبد خرید
            </Button>
          </div>
        ) : (
          variant && (
            <StockAlertButton key={variant.id} variantId={variant.id} productNameFa={product.nameFa} />
          )
        )}

        {error && (
          <p role="alert" className="mt-4 text-2xs text-danger">
            {error}
          </p>
        )}

        <div className="mt-10 flex flex-wrap items-center gap-4 border-t border-line pt-6 text-sm">
          <span className="text-soft">این رو بفرست برای</span>
          <a
            href={`${contact.whatsapp.url}?text=${encodeURIComponent(product.nameFa)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center text-body underline underline-offset-4 transition-colors hover:text-strong"
          >
            واتساپ
          </a>
          <a
            href={contact.instagram.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center text-body underline underline-offset-4 transition-colors hover:text-strong"
          >
            اینستاگرام
          </a>
        </div>

        {product.descriptionHtml && (
          <div
            className="prose-fa mt-10 max-w-none text-base leading-loose text-body"
            /* Sanitised at scrape time to a small tag subset — see scripts/scrape.ts. */
            dangerouslySetInnerHTML={{ __html: product.descriptionHtml }}
          />
        )}
      </div>
    </div>
  )
}
