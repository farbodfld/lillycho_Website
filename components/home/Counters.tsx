'use client'

/**
 * Movement seven: the numbers.
 *
 * Only figures that can be pointed at a source appear here. The flavour count
 * is computed from the real catalogue, so it can never drift from the data. The
 * shipping window is the banner the live shop runs. The follower count is the
 * one figure taken on trust.
 *
 * No revenue figures, no "happy customers", no review scores: none of those
 * exist to verify.
 */

import { productsByCategory } from '@/data/products'
import { useGsap } from '@/lib/motion'
import { toPersianDigits } from '@/lib/format'

const crystalFlavours = productsByCategory('crystals').length

const STATS = [
  {
    value: crystalFlavours,
    suffix: '',
    labelFa: 'طعم کریستال',
    // Counted from data/products.ts, so it tracks the catalogue automatically.
    decimals: 0,
  },
  {
    value: 32.8,
    suffix: 'هزار',
    labelFa: 'دنبال‌کننده در اینستاگرام',
    decimals: 1,
  },
  {
    value: 4,
    suffix: 'روز کاری',
    labelFa: 'تا رسیدن سفارش آماده',
    decimals: 0,
  },
] as const

export function Counters() {
  const ref = useGsap(({ scope, reduced, gsap }) => {
    const numbers = scope.querySelectorAll<HTMLElement>('[data-stat]')

    for (const el of numbers) {
      const target = Number(el.dataset.stat)
      const decimals = Number(el.dataset.decimals ?? 0)
      const render = (n: number) => {
        el.textContent = toPersianDigits(n.toFixed(decimals))
      }

      if (reduced) {
        render(target)
        continue
      }

      const counter = { n: 0 }
      render(0)
      gsap.to(counter, {
        n: target,
        duration: 1.8,
        ease: 'power2.out',
        onUpdate: () => render(counter.n),
        scrollTrigger: { trigger: el, start: 'top 82%', once: true },
      })
    }
  })

  return (
    <section
      ref={ref}
      aria-labelledby="numbers-heading"
      /* The one place centred text is right: a full dark field with nothing
         else competing for the middle. */
      className="bg-ink px-6 py-24 text-center md:py-32"
    >
      <h2 id="numbers-heading" className="sr-only">
        لی‌لی‌چو در عدد
      </h2>
      <dl className="mx-auto grid max-w-4xl gap-12 sm:grid-cols-3">
        {STATS.map((stat) => (
          <div key={stat.labelFa}>
            <dd className="font-display text-5xl text-gold md:text-6xl">
              <span data-stat={stat.value} data-decimals={stat.decimals}>
                {toPersianDigits(stat.value.toFixed(stat.decimals))}
              </span>
              {stat.suffix && (
                <span className="ms-2 align-middle text-xl text-mauve">{stat.suffix}</span>
              )}
            </dd>
            <dt className="mt-3 text-sm text-lilac">{stat.labelFa}</dt>
          </div>
        ))}
      </dl>
    </section>
  )
}
