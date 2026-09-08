'use client'

/**
 * The hero movement.
 *
 * The canvas is pinned and scrubbed while the copy arrives through a circle
 * wipe timed to the burst at the centre of the clip — the headline appears as
 * the light peaks, not on a timer of its own. The section then un-pins straight
 * into the brand statement, whose ground is the frame's own edge colour, so
 * there is no seam where the film ends and the page begins.
 */

import { useCallback, useRef, useState } from 'react'
import { site } from '@/data/site'
import { useReducedMotion } from '@/lib/useMediaQuery'
import { HeroCanvas } from './HeroCanvas'

/** The burst peaks around here in the scrubbed sequence. */
const REVEAL_AT = 0.26
const REVEAL_OVER = 0.16

/**
 * The exit is measured against the pin, not against the frame sequence. The
 * frames run accelerated so the candy has settled by roughly half way; timing
 * the copy off that clock too would have the headline gone before the reader
 * had finished the first screen of scrolling.
 */
const EXIT_AT = 0.8
const EXIT_OVER = 0.14

export function Hero() {
  const copyRef = useRef<HTMLDivElement>(null)
  const cueRef = useRef<HTMLDivElement>(null)
  const [revealed, setRevealed] = useState(false)

  const onProgress = useCallback((frame: number, scroll: number) => {
    const copy = copyRef.current
    const cue = cueRef.current

    if (copy) {
      // Reveal rides the burst; the exit rides the pin.
      const t = Math.min(1, Math.max(0, (frame - REVEAL_AT) / REVEAL_OVER))
      const exit = Math.min(1, Math.max(0, (scroll - EXIT_AT) / EXIT_OVER))
      copy.style.clipPath = `circle(${(t * 78).toFixed(2)}% at 50% 46%)`
      copy.style.opacity = String(Math.min(1, t * 1.6) * (1 - exit))
      copy.style.transform = `translateY(${(exit * -3).toFixed(2)}rem)`
      if (t > 0.9) setRevealed(true)
    }

    // The cue is an invitation to start, so it leaves as soon as you have.
    if (cue) cue.style.opacity = String(Math.max(0, 1 - scroll * 22))
  }, [])

  const reduced = useReducedMotion()

  const copy = (
    <>
      <p className="font-latin text-4xl text-cream drop-shadow-[0_2px_24px_rgba(21,10,32,0.55)] sm:text-6xl">
        {site.nameLatin}
      </p>
      <h1
        id="hero-heading"
        className="font-display mt-4 text-3xl leading-[1.3] text-cream drop-shadow-[0_2px_28px_rgba(21,10,32,0.7)] sm:text-5xl md:text-6xl"
      >
        {site.taglineFa}
      </h1>
    </>
  )

  // With no scrub there is nothing to scroll through, so the section collapses
  // to a single screen: the still, the headline over it, and straight on.
  if (reduced) {
    return (
      <section aria-labelledby="hero-heading" className="relative h-svh">
        <HeroCanvas />
        {/* A soft scrim behind the copy. The burst peaks at near-white, and
            white type over it would not clear AA on its own; a drop shadow
            alone only fakes it. This darkens the middle just enough while
            leaving the candy readable around it. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(ellipse 78% 42% at 50% 46%, rgb(21 10 32 / 0.52) 0%, rgb(21 10 32 / 0.28) 55%, transparent 78%)',
          }}
        />
        <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
          <div className="max-w-3xl">{copy}</div>
        </div>
      </section>
    )
  }

  return (
    <section
      aria-labelledby="hero-heading"
      /* Generous pinned range: the film needs room, and this is the whole first
         impression. Mobile gets a shorter run so products arrive sooner. */
      className="relative h-[220svh] md:h-[280svh]"
    >
      <HeroCanvas onProgress={onProgress} />

      {/* The overlay spans the whole pinned range and sticks from the first
          pixel of scroll. Pulling a sibling up with a negative margin instead
          leaves it below the fold until the scroll reaches its static position,
          which is most of the way through the hero. */}
      <div className="pointer-events-none absolute inset-0">
        <div className="sticky top-0 flex h-svh flex-col items-center justify-center overflow-hidden px-6 text-center">
          <div
            ref={copyRef}
            className="relative max-w-3xl"
            style={{ clipPath: 'circle(0% at 50% 46%)', opacity: 0 }}
          >
            {/* Travels with the copy through the circle wipe, so the scrim is
                never visible before the headline it exists to support. */}
            <div
              aria-hidden
              className="absolute -inset-x-16 -inset-y-14"
              style={{
                backgroundImage:
                  'radial-gradient(ellipse 62% 52% at 50% 50%, rgb(21 10 32 / 0.55) 0%, rgb(21 10 32 / 0.3) 55%, transparent 78%)',
              }}
            />
            <div className="relative">
              {copy}
            </div>
          </div>

          <div
            ref={cueRef}
            className="absolute bottom-10 flex flex-col items-center gap-2 text-mauve"
            aria-hidden
          >
            <span className="text-2xs">بچرخون</span>
            <span className="block h-10 w-px bg-linear-to-b from-mauve/70 to-transparent" />
          </div>
        </div>
      </div>

      {/* The reveal is decorative; the heading itself is always in the a11y tree. */}
      <span className="sr-only" aria-live="polite">
        {revealed ? `${site.nameLatin} — ${site.taglineFa}` : ''}
      </span>
    </section>
  )
}
