'use client'

/**
 * Lenis smooth scroll, wired into GSAP's ticker so ScrollTrigger and the hero
 * frame scrub stay in step with it. Without this the canvas lags the page.
 *
 * Disabled entirely under reduced motion — smoothing is itself motion.
 */

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { loadGsap, prefersReducedMotion } from '@/lib/motion'

export function SmoothScroll() {
  const pathname = usePathname()

  useEffect(() => {
    if (prefersReducedMotion()) return

    let teardown: (() => void) | null = null
    let cancelled = false

    // Both libraries load in their own chunk after paint. Until they arrive the
    // page scrolls natively, which is the correct fallback rather than a
    // degraded one.
    void Promise.all([import('lenis'), loadGsap()]).then(([{ default: Lenis }, { gsap, ScrollTrigger }]) => {
      if (cancelled) return

      const lenis = new Lenis({
        duration: 1.15,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
        // Touch devices already have momentum; smoothing it again feels laggy.
        syncTouch: false,
      })

      const raf = (time: number) => lenis.raf(time * 1000)
      lenis.on('scroll', ScrollTrigger.update)
      gsap.ticker.add(raf)
      gsap.ticker.lagSmoothing(0)

      teardown = () => {
        gsap.ticker.remove(raf)
        lenis.destroy()
      }
    })

    return () => {
      cancelled = true
      teardown?.()
    }
  }, [])

  // A new route starts at the top, and its triggers are measured against the
  // fresh layout rather than the previous page's height.
  useEffect(() => {
    window.scrollTo(0, 0)
    void loadGsap().then(({ ScrollTrigger }) => ScrollTrigger.refresh())
  }, [pathname])

  return null
}
