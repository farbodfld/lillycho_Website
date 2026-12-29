'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { formatNumber, toPersianDigits } from '@/lib/format'
import type { ListedProduct } from '@/lib/listing'
import { found } from '@/lib/search'
import { ProductCard } from '@/components/ProductCard'

/**
 * A list of products with search, filters and sorting, all in the browser: the
 * page itself is prerendered with every product in it, and stays that way
 * without scripts. What is in stock comes first; nothing is hidden by default.
 */

const SORTS = {
  default: 'موجودها اول',
  cheap: 'ارزان‌ترین',
  dear: 'گران‌ترین',
} as const
type Sort = keyof typeof SORTS

const PRICES = [100_000, 300_000, 500_000, 1_000_000, 2_000_000]

const SELECT =
  'min-h-11 cursor-pointer rounded-full border-[1.5px] border-line bg-surface ps-4 pe-3 text-sm font-semibold text-strong hover:border-edge'
const CHIP =
  'inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-[1.5px] border-line bg-surface px-4 text-sm font-semibold text-strong transition-colors hover:border-edge aria-pressed:border-violet aria-pressed:bg-violet aria-pressed:text-white'

export function ProductBrowser({ products }: { products: ListedProduct[] }) {
  const searchRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [inStockOnly, setInStockOnly] = useState(false)
  const [type, setType] = useState<string | null>(null)
  const [limit, setLimit] = useState(0)
  const [sort, setSort] = useState<Sort>('default')

  // The magnifier in the header leads here.
  useEffect(() => {
    if (window.location.hash === '#search') searchRef.current?.focus()
  }, [])

  const types = useMemo(() => [...new Set(products.flatMap((product) => product.types))], [products])
  /** Only limits that leave something out, and something in. */
  const limits = useMemo(
    () => PRICES.filter((price) => new Set(products.map((product) => product.priceToman <= price)).size === 2),
    [products],
  )

  const visible = useMemo(
    () =>
      products
        .filter(
          (product) =>
            (!inStockOnly || product.inStock) &&
            (!type || product.types.includes(type)) &&
            (!limit || product.priceToman <= limit) &&
            found(product.search, query),
        )
        .sort((a, b) => {
          if (sort === 'cheap') return a.priceToman - b.priceToman
          if (sort === 'dear') return b.priceToman - a.priceToman
          return Number(b.inStock) - Number(a.inStock)
        }),
    [products, query, inStockOnly, type, limit, sort],
  )

  const clear = () => {
    setQuery('')
    setInStockOnly(false)
    setType(null)
    setLimit(0)
  }

  return (
    <>
      <div role="search" className="mt-6 lg:mt-8">
        <label htmlFor="search" className="sr-only">
          جستجو بین محصول‌ها
        </label>
        <input
          ref={searchRef}
          id="search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="دنبال چی می‌گردی؟"
          autoComplete="off"
          className="min-h-12 w-full max-w-xl rounded-full border-[1.5px] border-edge bg-surface px-5 text-base text-strong placeholder:text-soft"
        />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" aria-pressed={inStockOnly} onClick={() => setInStockOnly((on) => !on)} className={CHIP}>
            فقط موجودها
          </button>
          {types.length > 1 &&
            types.map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={type === name}
                onClick={() => setType(type === name ? null : name)}
                className={CHIP}
              >
                {name}
              </button>
            ))}
          {limits.length > 0 && (
            <select aria-label="قیمت" value={limit} onChange={(event) => setLimit(Number(event.target.value))} className={SELECT}>
              <option value={0}>همه‌ی قیمت‌ها</option>
              {limits.map((price) => (
                <option key={price} value={price}>
                  تا {formatNumber(price)} تومان
                </option>
              ))}
            </select>
          )}
          <select aria-label="ترتیب نمایش" value={sort} onChange={(event) => setSort(event.target.value as Sort)} className={SELECT}>
            {Object.entries(SORTS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <p className="mt-4 text-sm text-soft" aria-live="polite">
        {toPersianDigits(visible.length)} محصول
      </p>
      <h2 className="sr-only">محصول‌ها</h2>

      {visible.length === 0 ? (
        <div className="py-20 text-center">
          <p className="text-lg font-semibold text-strong">چیزی با این مشخصات پیدا نشد.</p>
          <button
            type="button"
            onClick={clear}
            className="mt-2 inline-flex min-h-11 items-center font-semibold text-brand underline underline-offset-4"
          >
            پاک کردن جستجو و فیلترها
          </button>
        </div>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-5 lg:gap-y-9.5">
          {visible.map((product, i) => (
            <li key={product.slug} className={i < 8 ? undefined : 'later [--tall:16rem] lg:[--tall:22rem]'}>
              <ProductCard product={product} priority={i < 2} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
