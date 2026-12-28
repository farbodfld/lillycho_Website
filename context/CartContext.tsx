'use client'

/**
 * Cart state, client side.
 *
 * This used to own the cart in `localStorage`. It no longer owns anything: the
 * cart lives in the database, and this is a thin shell that calls server
 * actions and holds whatever the server said the cart now is.
 *
 * That matters for more than tidiness. A cart the browser owns is a cart the
 * browser can edit, and the browser is where the customer is. Prices, stock
 * limits and totals are all decided on the server now.
 *
 * The public API is unchanged, so `CartDrawer`, `CartPage`, `SiteHeader`,
 * `PersistentCta` and `Checkout` did not have to change.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useTransition,
} from 'react'
import {
  addToCartAction,
  clearCartAction,
  getCartAction,
  removeFromCartAction,
  setCartQuantityAction,
} from '@/app/actions/cart'
import { EMPTY_CART_VIEW, type CartLineView, type CartView } from '@/lib/cart-view'

interface CartValue {
  lines: CartLineView[]
  count: number
  subtotalToman: number
  /** False until the cart has been read, and while a mutation is in flight. */
  ready: boolean
  isOpen: boolean
  /** The last thing the server refused, in Persian, or null. */
  error: string | null
  add: (variantId: string, quantity?: number) => void
  setQuantity: (key: string, quantity: number) => void
  remove: (key: string) => void
  clear: () => void
  open: () => void
  close: () => void
}

const CartContext = createContext<CartValue | null>(null)

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<CartView>(EMPTY_CART_VIEW)
  const [loaded, setLoaded] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  // The cart is keyed by a cookie, so reading it on the server would force
  // every page into dynamic rendering. It is fetched once here instead.
  useEffect(() => {
    let cancelled = false
    void getCartAction()
      .then((next) => {
        if (!cancelled) setCart(next)
      })
      .catch(() => {
        // An unreachable cart is an empty cart, not a broken page.
      })
      .finally(() => {
        if (!cancelled) setLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  /**
   * Runs a cart action and adopts whatever cart comes back. Errors are shown
   * rather than swallowed: "nothing happened" is the worst outcome when
   * someone taps «افزودن به سبد».
   */
  const run = useCallback((action: () => Promise<CartView>, openOnSuccess = false) => {
    setError(null)
    startTransition(async () => {
      try {
        const next = await action()
        setCart(next)
        if (openOnSuccess) setIsOpen(true)
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'یه چیزی درست پیش نرفت.')
      }
    })
  }, [])

  const value = useMemo<CartValue>(
    () => ({
      lines: cart.lines,
      count: cart.count,
      subtotalToman: cart.subtotalToman,
      ready: loaded && !pending,
      isOpen,
      error,
      add: (variantId, quantity = 1) =>
        run(() => addToCartAction({ variantId, quantity }), true),
      setQuantity: (key, quantity) => run(() => setCartQuantityAction({ key, quantity })),
      remove: (key) => run(() => removeFromCartAction(key)),
      clear: () => run(() => clearCartAction()),
      open: () => setIsOpen(true),
      close: () => setIsOpen(false),
    }),
    [cart, loaded, pending, isOpen, error, run],
  )

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart(): CartValue {
  const value = useContext(CartContext)
  if (!value) throw new Error('useCart must be used inside CartProvider')
  return value
}

export { EMPTY_CART_VIEW }
export type { CartLineView, CartView }
