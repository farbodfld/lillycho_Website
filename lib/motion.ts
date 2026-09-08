'use client'

/**
 * The site's single motion vocabulary.
 *
 * Every animation on the site is composed from what is defined here: two
 * easings, four durations, one stagger. Defining them once is what stops the
 * page reading as a pile of unrelated effects.
 *
 * GSAP is loaded on demand rather than imported at the top of every component.
 * It is a large dependency, and a statically imported one lands in the first
 * client bundle — parsed and executed before the page is interactive, for
 * animation that cannot happen until the reader scrolls. `loadGsap()` fetches
 * it once, in a chunk of its own, after hydration.
 *
 * Nothing here runs when the visitor asks for reduced motion: elements resolve
 * straight to their final state instead.
 */

import { useEffect, useRef } from 'react'
import type { gsap as GsapNamespace } from 'gsap'
import type { ScrollTrigger as ScrollTriggerClass } from 'gsap/ScrollTrigger'

export interface Gsap {
  gsap: typeof GsapNamespace
  ScrollTrigger: typeof ScrollTriggerClass
}

let pending: Promise<Gsap> | null = null

/** Loads GSAP and ScrollTrigger once, registering the plugin on first use. */
export function loadGsap(): Promise<Gsap> {
  pending ??= Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(
    ([core, scrollTrigger]) => {
      const gsap = core.gsap ?? core.default
      const { ScrollTrigger } = scrollTrigger
      gsap.registerPlugin(ScrollTrigger)
      return { gsap, ScrollTrigger }
    },
  )
  return pending
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Entrances are slow and confident; exits get out of the way. */
export const EASE = {
  enter: 'cubic-bezier(0.16, 0.84, 0.28, 1)',
  exit: 'cubic-bezier(0.55, 0, 0.85, 0.35)',
} as const

/** GSAP-flavoured equivalents of the two easings above. */
export const GSAP_EASE = {
  enter: 'power3.out',
  exit: 'power2.in',
} as const

export const DURATION = {
  /** Micro-interactions: hover, press, toggle. */
  fast: 0.2,
  /** State changes: a panel opening, an item entering the cart. */
  medium: 0.45,
  /** Section entrances. */
  slow: 0.9,
  /** The one or two moments the page wants you to notice. */
  cinematic: 1.2,
} as const

export const STAGGER = 0.09

/**
 * The section entrance types. Nothing appears all at once, and no two
 * consecutive sections on a page may use the same one.
 */
export type EntranceType = 'rise' | 'unveil' | 'from-start' | 'from-end' | 'settle' | 'facet'

/** Initial state per entrance type; the timeline always animates back to neutral. */
const ENTRANCE_FROM: Record<EntranceType, Record<string, unknown>> = {
  /** Lines lift into place. */
  rise: { y: 44, opacity: 0 },
  /** A wipe from below, as if the type were being poured in. */
  unveil: { clipPath: 'inset(105% 0 0 0)', opacity: 0, duration: DURATION.cinematic },
  /** RTL: enters from the right, the reading origin. */
  'from-start': { x: 72, opacity: 0 },
  /** RTL: enters from the left. */
  'from-end': { x: -72, opacity: 0 },
  /** Weight settling, used where something lands rather than arrives. */
  settle: { y: -28, scale: 0.97, opacity: 0 },
  /** The chamfer opening up, echoing a cut crystal. */
  facet: {
    clipPath: 'polygon(0 0, 0 0, 0 100%, 0 100%)',
    opacity: 0,
    duration: DURATION.cinematic,
  },
}

/**
 * Runs GSAP work inside a context scoped to a ref, and reverts it on unmount.
 *
 * Every ScrollTrigger created inside the callback is killed with the context,
 * so route changes leave nothing behind. The callback runs once GSAP has
 * loaded, which is after paint — so it must not be relied on for anything the
 * page needs in order to be readable.
 */
export function useGsap(
  callback: (context: { scope: HTMLElement; reduced: boolean } & Gsap) => void,
  deps: React.DependencyList = [],
) {
  const ref = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const scope = ref.current
    if (!scope) return

    let context: { revert: () => void } | null = null
    let cancelled = false

    void loadGsap().then(({ gsap, ScrollTrigger }) => {
      if (cancelled || !ref.current) return
      const reduced = prefersReducedMotion()
      context = gsap.context(
        () => callback({ scope, reduced, gsap, ScrollTrigger }),
        scope,
      )
    })

    return () => {
      cancelled = true
      context?.revert()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return ref
}

/**
 * Attaches an entrance to a section, playing it when the section comes into
 * view. Marks the element ready so the CSS anti-flash rule releases it.
 */
export function useEntrance<T extends HTMLElement = HTMLElement>(
  type: EntranceType,
  options: { selector?: string; start?: string; stagger?: number } = {},
) {
  const { selector, start = 'top 78%', stagger = STAGGER } = options

  return useGsap(({ scope, reduced, gsap, ScrollTrigger }) => {
    const targets = selector
      ? Array.from(scope.querySelectorAll(selector))
      : Array.from(scope.children)

    scope.setAttribute('data-animate-ready', '')
    if (!targets.length) return

    if (reduced) {
      gsap.set(targets, { clearProps: 'all', opacity: 1 })
      return
    }

    const from = ENTRANCE_FROM[type]
    const timeline = gsap.timeline({ paused: true })
    timeline.from(targets, {
      ...from,
      duration: (from.duration as number | undefined) ?? DURATION.slow,
      ease: GSAP_EASE.enter,
      stagger,
    })

    // Someone can arrive below this section — a deep link, the back button, or
    // a fast flick. An entrance that only fires on *crossing* the trigger would
    // leave that content in its "from" state, which for a clip-based entrance
    // means invisible. So anything already scrolled past starts resolved.
    if (scope.getBoundingClientRect().top < window.innerHeight * 0.4) {
      timeline.progress(1)
      return
    }

    ScrollTrigger.create({
      trigger: scope,
      start,
      once: true,
      onEnter: () => timeline.play(),
    })
  }, [type, selector, start, stagger]) as React.RefObject<T | null>
}
