'use client'

import { useCallback, useSyncExternalStore } from 'react'

/**
 * Whether less than `share` of the screen still shows the film on the home page.
 * On a page without it, whether that much of a screen has been scrolled.
 */
export function usePastHero(share: number): boolean {
  const subscribe = useCallback((onChange: () => void) => {
    window.addEventListener('scroll', onChange, { passive: true })
    window.addEventListener('resize', onChange)
    return () => {
      window.removeEventListener('scroll', onChange)
      window.removeEventListener('resize', onChange)
    }
  }, [])

  return useSyncExternalStore(
    subscribe,
    () => {
      const hero = document.getElementById('hero')
      return hero
        ? hero.getBoundingClientRect().bottom < window.innerHeight * share
        : window.scrollY > window.innerHeight * (1 - share)
    },
    () => false,
  )
}
