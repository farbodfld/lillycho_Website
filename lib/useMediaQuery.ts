'use client'

import { useCallback, useSyncExternalStore } from 'react'

/**
 * Subscribes to a media query.
 *
 * A media query is an external store, so `useSyncExternalStore` is the right
 * tool: the value is available on the first client render rather than one
 * effect later, it stays hydration-safe via the server snapshot, and it
 * re-renders when the query flips — a phone rotating, or someone turning on
 * "reduce motion" while the page is open.
 */
export function useMediaQuery(query: string, serverValue = false): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    [query],
  )

  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => serverValue,
  )
}

export const useReducedMotion = () => useMediaQuery('(prefers-reduced-motion: reduce)')

/** True below the `md` breakpoint, matching the Tailwind scale. */
export const useIsMobileViewport = () => useMediaQuery('(max-width: 767px)')

/**
 * False during SSR and on the very first client render, true afterwards.
 * Lets a component hold back browser-only work without an extra effect.
 */
export function useIsMounted(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  )
}
