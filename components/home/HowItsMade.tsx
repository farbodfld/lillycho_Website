'use client'

/**
 * Movement four: how it is made.
 *
 * A line draws itself down the page as you scroll, connecting the four steps —
 * the same thread the syrup follows from pan to box. Numbered markers earn
 * their place here because this genuinely is a sequence, which is the only time
 * they should appear.
 *
 * Entrance: `from-start`, distinct from the movements either side of it.
 */

import { useRef } from 'react'
import { useGsap } from '@/lib/motion'
import { toPersianDigits } from '@/lib/format'

const STEPS = [
  {
    titleFa: 'شربت و شعله',
    bodyFa:
      'شکر و آب روی شعله می‌رن تا به دمای دقیقی برسن. چند درجه بالاتر یا پایین‌تر، و کریستال دیگه اون شفافیت رو نداره.',
  },
  {
    titleFa: 'رنگ و طعم',
    bodyFa:
      'طعم و رنگ هر بچ جداگانه ساخته می‌شه. برای همینه که هندونه و انگور و انبه، هر کدوم رنگ خودشون رو دارن.',
  },
  {
    titleFa: 'صبر کردن',
    bodyFa:
      'کریستال‌ها باید در محیط خشک و خنک آروم خشک بشن. این مرحله رو نمی‌شه عجله کرد؛ عجله یعنی کریستالِ کدر.',
  },
  {
    titleFa: 'بریدن و بسته‌بندی',
    bodyFa:
      'دونه‌دونه بریده و کاتر زده می‌شن، بعد بسته‌بندی می‌شن تا سالم و ترد به دستت برسن.',
  },
] as const

export function HowItsMade() {
  const pathRef = useRef<SVGPathElement>(null)

  const ref = useGsap(({ scope, reduced, gsap }) => {
    const path = pathRef.current
    const steps = scope.querySelectorAll('[data-step]')

    if (reduced) {
      // The line is decorative; without motion it simply exists, fully drawn.
      if (path) path.style.strokeDasharray = 'none'
      gsap.set(steps, { opacity: 1, x: 0 })
      scope.setAttribute('data-animate-ready', '')
      return
    }

    if (path) {
      const length = path.getTotalLength()
      gsap.set(path, { strokeDasharray: length, strokeDashoffset: length })
      gsap.to(path, {
        strokeDashoffset: 0,
        ease: 'none',
        scrollTrigger: { trigger: scope, start: 'top 70%', end: 'bottom 75%', scrub: 0.6 },
      })
    }

    // Each step arrives on its own as the line reaches it, rather than the
    // whole list appearing at once.
    for (const step of steps) {
      gsap.from(step, {
        x: 56,
        opacity: 0,
        duration: 0.9,
        ease: 'power3.out',
        scrollTrigger: { trigger: step, start: 'top 82%', once: true },
      })
    }

    scope.setAttribute('data-animate-ready', '')
  })

  return (
    <section
      ref={ref as React.RefObject<HTMLElement>}
      aria-labelledby="how-heading"
      className="relative bg-plum px-6 py-28 sm:px-10 md:py-36"
    >
      <div className="mx-auto max-w-5xl">
        <h2 id="how-heading" className="font-display text-4xl text-cream md:text-5xl">
          چطور ساخته می‌شه
        </h2>
        <p className="mt-4 max-w-lg text-base leading-loose text-mauve">
          همه‌چیز دستیه و در بچ‌های کوچیک. سفارش که ثبت می‌شه، تازه ساختش شروع می‌شه.
        </p>

        <div className="relative mt-16">
          {/* The thread. Positioned at the start edge so it reads right-to-left. */}
          <svg
            className="pointer-events-none absolute inset-y-0 start-3 w-16 overflow-hidden"
            viewBox="0 0 60 800"
            preserveAspectRatio="none"
            aria-hidden
            focusable="false"
          >
            <path
              ref={pathRef}
              d="M30 0 C 8 120, 52 200, 30 300 S 8 480, 30 580 S 52 720, 30 800"
              fill="none"
              stroke="var(--color-gold)"
              strokeWidth="1.5"
              strokeLinecap="round"
              opacity="0.75"
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          <ol className="space-y-14 ps-20 sm:ps-24">
            {STEPS.map((step, i) => (
              <li key={step.titleFa} data-step className="relative">
                <span
                  className="absolute -start-20 top-1 grid size-11 place-items-center border border-gold/45 text-sm text-gold sm:-start-24"
                  aria-hidden
                >
                  {toPersianDigits(i + 1)}
                </span>
                <h3 className="font-display text-2xl text-cream">{step.titleFa}</h3>
                <p className="mt-2 max-w-md text-base leading-loose text-mauve">{step.bodyFa}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}
