import Link from 'next/link'
import { JEWELS, type Product } from '@/lib/catalog-types'
import { formatPrice } from '@/lib/format'
import { ProductImage } from '@/components/ProductImage'
import { cn } from '@/lib/cn'

/**
 * A product card.
 *
 * Not a rounded box with a grey shadow: the tile is chamfered on one corner —
 * a cut, like the candy — and lit with the product's own jewel accent. Out of
 * stock items keep their card and their page; the breadth of the flavour range
 * is part of the brand story even when a flavour is between batches.
 */

interface Props {
  product: Product
  /** Cards in the first row get eager images; the rest do not. */
  priority?: boolean
  className?: string
}

export function ProductCard({ product, priority = false, className }: Props) {
  return (
    <article
      className={cn('group relative', className)}
      style={{ '--accent': JEWELS[product.accent] } as React.CSSProperties}
    >
      {/* The link takes its accessible name from its own contents — the
          heading and the price. An aria-labelledby pointing at only the
          heading would contradict the visible text. */}
      <Link href={`/product/${product.slug}`} className="block focus-visible:outline-none">
        <ProductImage
          product={product}
          /* The heading beside it already names the product, so the image is
             decorative here and would only repeat itself. */
          alt=""
          priority={priority}
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 300px"
          className="facet aspect-square transition-transform duration-500 ease-out group-hover:scale-[1.015] group-focus-within:ring-2 group-focus-within:ring-lilac group-focus-within:ring-offset-2 group-focus-within:ring-offset-ink"
          imageClassName="p-6 transition-transform duration-700 ease-out group-hover:scale-[1.04]"
        />

        <div className="pt-4">
          <h3 className="font-display text-lg leading-snug text-cream">{product.nameFa}</h3>
          <p className="mt-1.5 text-sm text-gold">
            {formatPrice(product.priceToman, product.priceMaxToman)}
          </p>
        </div>
      </Link>

      {/* A hairline in the product's own colour, drawn on hover. */}
      <span
        aria-hidden
        className="mt-3 block h-px w-0 bg-[var(--accent)] transition-[width] duration-500 ease-out group-hover:w-full group-focus-within:w-full"
      />
    </article>
  )
}
