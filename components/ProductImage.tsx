import Image from 'next/image'
import { TILES, type Product } from '@/lib/catalog-types'
import { cn } from '@/lib/cn'

/**
 * A product's photo on its flat light tile.
 *
 * A prepared photo (lib/product-photo.ts) has pure white around the product;
 * `multiply` turns that white into the tile. An original one fills the tile.
 */

interface Props {
  product: Pick<Product, 'nameFa' | 'accent' | 'photos' | 'inStock'>
  sizes: string
  priority?: boolean
  /** Index into `product.photos`. */
  index?: number
  className?: string
  imageClassName?: string
  /** Pass `''` where a heading beside the image already names the product. */
  alt?: string
}

export function ProductImage({ product, sizes, priority = false, index = 0, className, imageClassName, alt }: Props) {
  const photo = product.photos[index]

  return (
    <div
      className={cn('relative overflow-hidden rounded-tile lg:rounded-card', className)}
      style={{ backgroundColor: TILES[product.accent] }}
    >
      {photo ? (
        <Image
          src={photo.url}
          alt={alt ?? `${product.nameFa} — لی‌لی‌چو`}
          fill
          sizes={sizes}
          preload={priority}
          fetchPriority={priority ? 'high' : undefined}
          className={cn(photo.onTile ? 'object-contain p-[4%] mix-blend-multiply' : 'object-cover', imageClassName)}
        />
      ) : (
        /* A real product whose photo has not been shot yet, not a blank box. */
        <div className="grid h-full place-items-center px-5 text-center text-xs text-plum">
          عکس این محصول هنوز اضافه نشده
        </div>
      )}

      {!product.inStock && (
        <span className="absolute start-2.5 top-2.5 rounded-full bg-plum px-3 py-1 text-2xs font-semibold text-white">
          ناموجود
        </span>
      )}
    </div>
  )
}
