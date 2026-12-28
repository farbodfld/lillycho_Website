'use client'

/**
 * Filter and sort for a category listing.
 *
 * In-stock items lead by default, because a grid that opens on a wall of
 * «ناموجود» reads as a closed shop. Out-of-stock items are still shown, never
 * hidden — the breadth of the flavour range is part of the brand story.
 */

import { useMemo, useState } from 'react'
import type { Product } from '@/lib/catalog-types'
import { toPersianDigits } from '@/lib/format'
import { ProductCard } from '@/components/ProductCard'
import { cn } from '@/lib/cn'

type Sort = 'default' | 'price-asc' | 'price-desc'

const SORTS: { value: Sort; labelFa: string }[] = [
  { value: 'default', labelFa: 'موجودها اول' },
  { value: 'price-asc', labelFa: 'ارزان‌ترین' },
  { value: 'price-desc', labelFa: 'گران‌ترین' },
]

export function CategoryBrowser({ products }: { products: Product[] }) {
  const [inStockOnly, setInStockOnly] = useState(false)
  const [sort, setSort] = useState<Sort>('default')

  const visible = useMemo(() => {
    const filtered = inStockOnly ? products.filter((p) => p.inStock) : [...products]
    return filtered.sort((a, b) => {
      if (sort === 'price-asc') return a.priceToman - b.priceToman
      if (sort === 'price-desc') return b.priceToman - a.priceToman
      return Number(b.inStock) - Number(a.inStock) || b.priceToman - a.priceToman
    })
  }, [products, inStockOnly, sort])

  const inStockCount = products.filter((p) => p.inStock).length

  return (
    <>
      <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-y border-lilac/15 py-3">
        <div className="flex items-center gap-3">
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-mauve">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) => setInStockOnly(e.target.checked)}
              className="size-5 accent-[var(--color-gold)]"
            />
            فقط موجودها
            <span className="text-lilac">({toPersianDigits(inStockCount)})</span>
          </label>
        </div>

        <div className="flex items-center gap-1" role="group" aria-label="ترتیب نمایش">
          {SORTS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setSort(option.value)}
              aria-pressed={sort === option.value}
              className={cn(
                'inline-flex min-h-11 items-center px-3 text-sm transition-colors',
                sort === option.value ? 'text-gold' : 'text-mauve hover:text-cream',
              )}
            >
              {option.labelFa}
            </button>
          ))}
        </div>
      </div>

      <p className="mt-4 text-2xs text-lilac" aria-live="polite">
        {toPersianDigits(visible.length)} محصول
      </p>

      {visible.length === 0 ? (
        /* Only reachable by filtering everything out, so it says how to undo that. */
        <div className="py-24 text-center">
          <p className="text-base text-mauve">همه‌ی محصول‌های این بخش فعلاً ناموجودن.</p>
          <button
            type="button"
            onClick={() => setInStockOnly(false)}
            className="mt-3 inline-flex min-h-11 items-center text-sm text-gold underline underline-offset-4"
          >
            نمایش همه
          </button>
        </div>
      ) : (
        <>
          {/* The cards are h3s. Without this the page jumps h1 to h3, which is
              exactly the kind of gap that makes heading navigation useless. */}
          <h2 className="sr-only">محصول‌ها</h2>
          <ul className="mt-8 grid grid-cols-2 gap-x-5 gap-y-12 md:grid-cols-3 lg:grid-cols-4">
            {visible.map((product, i) => (
              <li key={product.slug}>
                <ProductCard product={product} priority={i < 4} />
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}
