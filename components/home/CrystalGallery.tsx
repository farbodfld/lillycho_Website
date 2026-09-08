'use client'

/**
 * Movement three: the crystals, the signature product.
 *
 * A horizontal scroll gallery where the section's ground tints toward whichever
 * flavour is centred — the page takes on the colour of the candy you are
 * looking at. That tint is the whole idea; the cards themselves stay quiet.
 *
 * On a narrow screen this is a native horizontal scroll with snap points rather
 * than a scroll-jacked pin, because hijacking a phone's scroll to move
 * something sideways is how carousels become unusable.
 */

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { JEWELS, productsByCategory } from '@/data/products'
import { formatPrice } from '@/lib/format'
import { ProductImage } from '@/components/ProductImage'
import { ButtonLink } from '@/components/ui/Button'

const crystals = productsByCategory('crystals')

export function CrystalGallery() {
  const scrollerRef = useRef<HTMLUListElement>(null)
  const [activeIndex, setActiveIndex] = useState(0)

  // Track which card is nearest the centre of the scroller, and tint from it.
  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) return

    const observer = new IntersectionObserver(
      (entries) => {
        const centred = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
        if (!centred) return
        const index = Number((centred.target as HTMLElement).dataset.index)
        if (Number.isFinite(index)) setActiveIndex(index)
      },
      { root: scroller, threshold: [0.5, 0.75, 1], rootMargin: '0px -35% 0px -35%' },
    )

    for (const item of scroller.querySelectorAll('[data-index]')) observer.observe(item)
    return () => observer.disconnect()
  }, [])

  const active = crystals[activeIndex]
  const tint = active ? JEWELS[active.accent] : JEWELS.grape

  return (
    <section
      aria-labelledby="crystals-heading"
      className="relative overflow-hidden bg-plum py-24 md:py-32"
    >
      {/* The tint layer. Separate from the background so the transition can be
          slow and the ground underneath stays constant. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 transition-[background-color] duration-1000 ease-out"
        style={{ backgroundColor: `color-mix(in srgb, ${tint} 17%, transparent)` }}
      />

      <div className="relative">
        <div className="mx-auto max-w-7xl px-6 sm:px-10">
          <h2 id="crystals-heading" className="font-display text-4xl text-cream md:text-5xl">
            کریستال خوراکی
          </h2>
          <p className="mt-4 max-w-lg text-base leading-loose text-mauve sm:text-lg">
            شفاف، ترد، و در هر طعم یک رنگ. کریستال‌ها به‌صورت دوره‌ای ساخته می‌شن، پس هر بار
            طعم‌های تازه‌ای در دسترسه.
          </p>
        </div>

        <ul
          ref={scrollerRef}
          className="mt-12 flex snap-x snap-mandatory gap-5 overflow-x-auto px-6 pb-6 sm:px-10 [scrollbar-width:thin]"
          aria-label="طعم‌های کریستال"
        >
          {crystals.map((product, index) => {
            const accent = JEWELS[product.accent]
            return (
              <li
                key={product.slug}
                data-index={index}
                className="w-[68vw] shrink-0 snap-center sm:w-[38vw] lg:w-[22vw]"
                style={{ '--accent': accent } as React.CSSProperties}
              >
                <Link href={`/product/${product.slug}`} className="group block">
                  <ProductImage
                    product={product}
                    alt={`${product.nameFa} — کریستال خوراکی دست‌ساز لی‌لی‌چو`}
                    sizes="(max-width: 640px) 68vw, (max-width: 1024px) 38vw, 22vw"
                    className="facet aspect-4/5"
                    imageClassName="p-7 transition-transform duration-700 ease-out group-hover:scale-105"
                  />
                  <h3 className="font-display mt-4 text-lg text-cream">{product.nameFa}</h3>
                  <p className="mt-1 text-sm text-gold">
                    {formatPrice(product.priceToman, product.priceMaxToman)}
                  </p>
                </Link>
              </li>
            )
          })}
        </ul>

        <div className="mx-auto mt-8 max-w-7xl px-6 sm:px-10">
          <ButtonLink href="/category/crystals" variant="secondary" size="lg">
            همه‌ی طعم‌ها
          </ButtonLink>
        </div>
      </div>
    </section>
  )
}
