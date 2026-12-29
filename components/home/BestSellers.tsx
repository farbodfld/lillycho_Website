import Link from 'next/link'
import { toCard, type Product } from '@/lib/catalog-types'
import { ProductCard } from '@/components/ProductCard'

/** Chosen in the panel. Sold-out ones never get here, and an empty list shows nothing. */
export function BestSellers({ heading, products }: { heading: string; products: Product[] }) {
  if (!products.length) return null

  return (
    <section id="best" aria-labelledby="best-heading" className="later [--tall:75rem] lg:[--tall:59rem] wrap pt-12 lg:pt-21">
      <div className="arrive flex items-baseline justify-between gap-5">
        <h2 id="best-heading" className="section-title">
          {heading}
        </h2>
        <Link
          href="/products"
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-end font-bold text-brand underline underline-offset-4 hover:text-strong"
        >
          همه<span className="sr-only lg:not-sr-only">&nbsp;محصولات</span>
        </Link>
      </div>
      <ul className="mt-3.5 grid grid-cols-2 gap-x-3 gap-y-6 md:grid-cols-3 lg:mt-6.5 lg:grid-cols-4 lg:gap-x-5 lg:gap-y-9.5">
        {products.map((product) => (
          <li key={product.slug} className="arrive">
            <ProductCard product={toCard(product)} />
          </li>
        ))}
      </ul>
    </section>
  )
}
