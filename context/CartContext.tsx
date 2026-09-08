'use client'

/**
 * Cart state. Front-end only — there is no payment gateway and no commerce
 * backend. Checkout produces a Persian order summary that the customer sends to
 * WhatsApp or Telegram, which is how the brand already takes orders.
 *
 * State lives in `localStorage` so a half-filled cart survives a refresh.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { productBySlug, type Product } from '@/data/products'
import { useIsMounted } from '@/lib/useMediaQuery'

/** Chosen variant values, keyed by the option label (سایز, نوع شکلات, ...). */
export type SelectedOptions = Record<string, string>

export interface CartLine {
  slug: string
  quantity: number
  options?: SelectedOptions
}

export interface ResolvedCartLine extends CartLine {
  product: Product
  /** Stable identity for a slug + option combination. */
  key: string
  lineTotalToman: number
}

interface CartValue {
  lines: ResolvedCartLine[]
  count: number
  subtotalToman: number
  /** True once localStorage has been read, so the UI can avoid a hydration flash. */
  ready: boolean
  isOpen: boolean
  add: (slug: string, quantity?: number, options?: SelectedOptions) => void
  setQuantity: (key: string, quantity: number) => void
  remove: (key: string) => void
  clear: () => void
  open: () => void
  close: () => void
}

const STORAGE_KEY = 'lillycho.cart.v1'

const CartContext = createContext<CartValue | null>(null)

const lineKey = (line: CartLine) =>
  [line.slug, ...Object.entries(line.options ?? {}).sort().flat()].join('|')

function readStored(): CartLine[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    // Drop anything whose product no longer exists after a re-scrape.
    return parsed.filter(
      (l): l is CartLine =>
        typeof l === 'object' &&
        l !== null &&
        typeof (l as CartLine).slug === 'string' &&
        Number.isFinite((l as CartLine).quantity) &&
        Boolean(productBySlug((l as CartLine).slug)),
    )
  } catch {
    // Private mode, cleared storage, or corrupt JSON: start empty.
    return []
  }
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  // Read once, lazily, rather than in a mount effect: that avoids a second
  // render pass and the flash of an empty cart it produces.
  const [lines, setLines] = useState<CartLine[]>(readStored)
  const [isOpen, setIsOpen] = useState(false)

  // The server has no localStorage, so its markup shows an empty cart. `ready`
  // is false for the hydrating render and true from the next one, and the value
  // below holds the cart back until then — so hydration always matches, and
  // consumers get one flag to show a skeleton against.
  const ready = useIsMounted()

  useEffect(() => {
    if (!ready) return
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lines))
    } catch {
      // Storage unavailable; the cart still works for this session.
    }
  }, [lines, ready])

  const add = useCallback((slug: string, quantity = 1, options?: SelectedOptions) => {
    if (!productBySlug(slug)) return
    setLines((current) => {
      const key = lineKey({ slug, quantity, options })
      const existing = current.find((l) => lineKey(l) === key)
      if (existing) {
        return current.map((l) =>
          lineKey(l) === key ? { ...l, quantity: l.quantity + quantity } : l,
        )
      }
      return [...current, { slug, quantity, ...(options ? { options } : {}) }]
    })
    setIsOpen(true)
  }, [])

  const setQuantity = useCallback((key: string, quantity: number) => {
    setLines((current) =>
      quantity <= 0
        ? current.filter((l) => lineKey(l) !== key)
        : current.map((l) => (lineKey(l) === key ? { ...l, quantity } : l)),
    )
  }, [])

  const remove = useCallback((key: string) => {
    setLines((current) => current.filter((l) => lineKey(l) !== key))
  }, [])

  const value = useMemo<CartValue>(() => {
    const resolved = (ready ? lines : []).flatMap<ResolvedCartLine>((line) => {
      const product = productBySlug(line.slug)
      if (!product) return []
      return [
        {
          ...line,
          product,
          key: lineKey(line),
          lineTotalToman: product.priceToman * line.quantity,
        },
      ]
    })

    return {
      lines: resolved,
      count: resolved.reduce((sum, l) => sum + l.quantity, 0),
      subtotalToman: resolved.reduce((sum, l) => sum + l.lineTotalToman, 0),
      ready,
      isOpen,
      add,
      setQuantity,
      remove,
      clear: () => setLines([]),
      open: () => setIsOpen(true),
      close: () => setIsOpen(false),
    }
  }, [lines, ready, isOpen, add, setQuantity, remove])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart(): CartValue {
  const value = useContext(CartContext)
  if (!value) throw new Error('useCart must be used inside CartProvider')
  return value
}
