'use client'

/**
 * Movement six: the marquee.
 *
 * Oversized type sliding as you scroll, tied to scroll position rather than
 * looping on a timer — motion that answers the reader instead of nagging them.
 * Under reduced motion the phrases simply sit still and stay readable.
 */

import { useRef } from 'react'
import { marquee } from '@/data/site'
import { useGsap } from '@/lib/motion'

export function Marquee() {
  const trackRef = useRef<HTMLDivElement>(null)

  const ref = useGsap(({ scope, reduced, gsap }) => {
    if (reduced || !trackRef.current) return
    gsap.to(trackRef.current, {
      xPercent: 32,
      ease: 'none',
      scrollTrigger: { trigger: scope, start: 'top bottom', end: 'bottom top', scrub: 0.8 },
    })
  })

  // Repeated so the track still reads as continuous once it has slid.
  const phrases = [...marquee, ...marquee, ...marquee]

  return (
    <section
      ref={ref as React.RefObject<HTMLElement>}
      aria-label="لی‌لی‌چو در یک نگاه"
      className="overflow-hidden border-y border-lilac/12 bg-ink py-10 md:py-14"
    >
      <div ref={trackRef} className="flex w-max -translate-x-[22%] items-center gap-10 md:gap-16">
        {phrases.map((phrase, i) => (
          <span key={`${phrase}-${i}`} className="flex shrink-0 items-center gap-10 md:gap-16">
            <span
              className="font-display text-[11vw] leading-none whitespace-nowrap text-cream/85 md:text-[7vw]"
              aria-hidden={i >= marquee.length}
            >
              {phrase}
            </span>
            <span className="size-2 shrink-0 rotate-45 bg-gold/70" aria-hidden />
          </span>
        ))}
      </div>
    </section>
  )
}
