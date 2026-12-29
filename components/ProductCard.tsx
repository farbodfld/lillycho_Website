import Link from 'next/link'
import type { CardProduct } from '@/lib/catalog-types'
import { formatPrice } from '@/lib/format'
import { ProductImage } from '@/components/ProductImage'
import { QuickAdd } from '@/components/product/QuickAdd'
import { cn } from '@/lib/cn'

/**
 * A product in a grid. Sold-out products keep their place, in full colour and
 * with a badge: the range of flavours is part of what the shop shows.
 */
export function ProductCard({
  product,
  priority = false,
  className,
}: {
  product: CardProduct
  /** Cards in the first row get eager images; the rest do not. */
  priority?: boolean
  className?: string
}) {
  return (
    <article className={cn('relative', className)}>
      <div className="relative">
        <Link
          href={`/product/${product.slug}`}
          tabIndex={-1}
          aria-hidden
          className="block transition-transform duration-300 ease-out hover:-translate-y-0.5"
        >
          <ProductImage
            product={product}
            alt=""
            priority={priority}
            sizes="(max-width: 640px) 46vw, (max-width: 1024px) 31vw, 290px"
            className="aspect-[1/1.07]"
          />
        </Link>
        {product.inStock && <QuickAdd product={product} className="absolute end-2 bottom-2 lg:end-3 lg:bottom-3" />}
      </div>

      <div className="mx-1 mt-1 lg:mx-1.5 lg:mt-1.5 lg:flex lg:flex-wrap lg:items-center lg:justify-between lg:gap-x-3">
        <h3 className="text-[1rem] leading-relaxed font-bold text-strong lg:text-lg">
          <Link href={`/product/${product.slug}`} className="inline-flex min-h-11 items-center">
            {product.nameFa}
          </Link>
        </h3>
        <p className="text-sm font-semibold text-brand lg:text-base">
          {formatPrice(product.priceToman, product.priceMaxToman)}
        </p>
      </div>
    </article>
  )
}
