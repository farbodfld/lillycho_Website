'use client'

/**
 * The floating action, which appears once the hero is behind you and then
 * stays. On a phone it offers the thing the brand most wants asked for — a
 * bespoke order; with something in the cart it switches to finishing that
 * instead, because completing an order beats starting a new one.
 */

import { usePathname } from 'next/navigation'
import { useCallback, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { useCart } from '@/context/CartContext'
import { toPersianDigits } from '@/lib/format'
import { cn } from '@/lib/cn'

/** Routes where a floating order button would be in the way of the real one. */
const HIDDEN_ON = ['/custom-order', '/checkout', '/cart']

export function PersistentCta() {
  const pathname = usePathname()
  const { count, ready } = useCart()
  const subscribe = useCallback((onChange: () => void) => {
    window.addEventListener('scroll', onChange, { passive: true })
    window.addEventListener('resize', onChange)
    return () => {
      window.removeEventListener('scroll', onChange)
      window.removeEventListener('resize', onChange)
    }
  }, [])

  const visible = useSyncExternalStore(
    subscribe,
    () => window.scrollY > window.innerHeight * 0.9,
    () => false,
  )

  if (HIDDEN_ON.some((route) => pathname.startsWith(route))) return null

  const hasItems = ready && count > 0

  return (
    <Link
      href={hasItems ? '/checkout' : '/custom-order'}
      className={cn(
        'fixed bottom-5 end-5 z-30 inline-flex min-h-13 items-center gap-2 bg-gold ps-6 pe-9 text-sm font-medium text-ink shadow-lg shadow-ink/40 facet',
        'transition-[opacity,transform] duration-500 ease-out hover:bg-[#eecb85] active:scale-[0.98]',
        visible ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-4 opacity-0',
      )}
      tabIndex={visible ? 0 : -1}
      aria-hidden={!visible}
    >
      {hasItems ? `ادامه‌ی سفارش (${toPersianDigits(count)})` : 'سفارش اختصاصی'}
    </Link>
  )
}
