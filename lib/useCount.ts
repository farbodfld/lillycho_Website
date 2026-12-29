'use client'

import { useEffect } from 'react'

/** Counts one look at a page, once the browser has nothing better to do. */
export function useCount(event: 'product.view' | 'checkout.start', slug?: string) {
  useEffect(() => {
    const timer = setTimeout(() => {
      navigator.sendBeacon?.('/api/count', JSON.stringify({ event, slug }))
    }, 2000)
    return () => clearTimeout(timer)
  }, [event, slug])
}
