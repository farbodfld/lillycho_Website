import Image from 'next/image'
import type { Product } from '@/lib/catalog-types'
import { JEWELS } from '@/lib/catalog-types'
import { cn } from '@/lib/cn'

/**
 * Every product photo on lillycho.ir is a studio shot on a white sweep. Dropped
 * straight onto this site's violet ground they read as glaring white boxes.
 *
 * So the photo is given a tile of its own: a wash of the product's jewel accent
 * over cream, with the image composited in `multiply`. White multiplies to the
 * tile colour and disappears; the product keeps its own colour and gains a
 * tint of its flavour. The result is a lit tile on a dark page — which is the
 * light-through-crystal idea the whole design is built on, arrived at from the
 * photography that actually exists rather than photography we wish existed.
 */

interface Props {
  product: Product
  sizes: string
  priority?: boolean
  /** Index into `product.images`. */
  index?: number
  className?: string
  imageClassName?: string
  /** Pass `''` where a heading beside the image already names the product. */
  alt?: string
}

export function ProductImage({
  product,
  sizes,
  priority = false,
  index = 0,
  className,
  imageClassName,
  alt,
}: Props) {
  const accent = JEWELS[product.accent]
  const source = product.images[index]

  return (
    <div
      className={cn('relative overflow-hidden bg-cream', className)}
      style={{ '--accent': accent } as React.CSSProperties}
    >
      {source ? (
        <Image
          src={source}
          alt={alt ?? `${product.nameFa} — لی‌لی‌چو`}
          fill
          sizes={sizes}
          priority={priority}
          loading={priority ? undefined : 'lazy'}
          className={cn(
            'object-contain mix-blend-multiply',
            !product.inStock && 'opacity-70 saturate-[0.45]',
            imageClassName,
          )}
        />
      ) : (
        /* A real product whose photo has not been shot yet, not a blank box. */
        <div className="grid h-full place-items-center px-5 text-center text-xs text-plum/70">
          عکس این محصول هنوز اضافه نشده
        </div>
      )}

      {/*
        The tint sits *over* the photo, not behind it. Behind, it only coloured
        the padding, and the photo's own near-white rectangle stayed visible as
        a panel inside the tile. Multiplied over the top it lands on photo and
        padding alike, so the tile reads as one lit surface.
      */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 mix-blend-multiply"
        style={{
          backgroundImage: `radial-gradient(circle at 50% 40%, var(--color-cream) 0%, color-mix(in srgb, ${accent} 16%, var(--color-cream)) 62%, color-mix(in srgb, ${accent} 42%, var(--color-cream)) 100%)`,
        }}
      />

      {/* Above the tint, so the label keeps its own contrast. */}
      {!product.inStock && (
        <span className="absolute end-0 top-0 bg-ink/90 px-3 py-1.5 text-2xs font-medium text-blush">
          ناموجود
        </span>
      )}
    </div>
  )
}
