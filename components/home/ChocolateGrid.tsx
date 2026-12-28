/**
 * Movement five: the chocolate collection.
 *
 * Entrance: `facet`, the chamfer opening from the start edge — used only here
 * and on the course block, and never next to another section that uses it.
 */

import { getProductsByCategory } from '@/lib/catalog'
import { Reveal } from '@/components/Reveal'
import { ProductCard } from '@/components/ProductCard'
import { ButtonLink } from '@/components/ui/Button'

export async function ChocolateGrid() {
  const chocolates = await getProductsByCategory('chocolates')

  return (
    <Reveal
      type="facet"
      /* Nine targets, so the stagger is tightened: at the default step the last
         card would arrive two seconds after the first, which reads as a stall
         rather than as choreography. */
      stagger={0.045}
      aria-labelledby="chocolates-heading"
      className="bg-ink px-6 py-28 sm:px-10 md:py-36"
    >
      <div className="mx-auto max-w-7xl">
        <div data-reveal className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <h2 id="chocolates-heading" className="font-display text-4xl text-cream md:text-5xl">
              شکلات دست‌ساز
            </h2>
            <p className="mt-4 max-w-md text-base leading-loose text-mauve">
              باکس‌ها و تبلتی‌های مغزدار، با شکلات تلخ و شیری و سفید. هر کدوم به سفارش آماده می‌شن.
            </p>
          </div>
          <ButtonLink href="/category/chocolates" variant="secondary">
            همه‌ی شکلات‌ها
          </ButtonLink>
        </div>

        <ul className="mt-14 grid grid-cols-2 gap-x-5 gap-y-12 lg:grid-cols-4">
          {chocolates.slice(0, 8).map((product, i) => (
            <li key={product.slug} data-reveal>
              <ProductCard product={product} priority={i < 4} />
            </li>
          ))}
        </ul>
      </div>
    </Reveal>
  )
}
