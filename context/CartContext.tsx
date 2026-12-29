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
 * and `Checkout` did not have to change.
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
import { usePathname } from 'next/navigation'
import {
  addToCartAction,
  clearCartAction,
  getCartAction,
  removeFromCartAction,
  setCartQuantityAction,
  setGiftNoteAction,
} from '@/app/actions/cart'
import { EMPTY_CART_VIEW, type CartLineView, type CartView } from '@/lib/cart-view'
import type { Result } from '@/lib/result'

interface CartValue {
  lines: CartLineView[]
  count: number
  subtotalToman: number
  /** False until the cart has been read, and while a mutation is in flight. */
  ready: boolean
  isOpen: boolean
  /** The last thing the server refused, in Persian, or null. */
  error: string | null
  /**
   * Resolves to what the server refused, in Persian, or to null. `quiet` leaves
   * the cart closed and the message to the caller.
   */
  add: (variantId: string, quantity?: number, options?: { quiet?: boolean }) => Promise<string | null>
  setQuantity: (key: string, quantity: number) => void
  remove: (key: string) => void
  /** What to write on the gift card; empty for no card. */
  giftNoteFa: string
  setGiftNote: (note: string) => Promise<string | null>
  clear: () => void
  open: () => void
  close: () => void
}

const CartContext = createContext<CartValue | null>(null)

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<CartView>(EMPTY_CART_VIEW)
  const [isOpen, setIsOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  // Placing an order empties the cart on the server and moves on without a page
  // load, so the pages an order leads to have to ask again.
  const ordered = /^\/(order|mock-gateway)\//.test(usePathname())
  // Which of the two the cart was read for. Until it is read again, the old
  // number of items is not shown.
  const [readFor, setReadFor] = useState<boolean | null>(null)

  // The cart is keyed by a cookie, so reading it on the server would force
  // every page into dynamic rendering. It is fetched here instead.
  useEffect(() => {
    let cancelled = false
    void getCartAction()
      .then((next) => {
        if (!cancelled) setCart(next.ok ? next.data : EMPTY_CART_VIEW)
      })
      .catch(() => {
        // An unreachable cart is an empty cart, not a broken page.
        if (!cancelled) setCart(EMPTY_CART_VIEW)
      })
      .finally(() => {
        if (!cancelled) setReadFor(ordered)
      })
    return () => {
      cancelled = true
    }
  }, [ordered])

  /**
   * Runs a cart action and adopts whatever cart comes back. Errors are shown
   * rather than swallowed: "nothing happened" is the worst outcome when
   * someone taps «افزودن به سبد».
   */
  const run = useCallback(
    (action: () => Promise<Result<CartView>>, { open = false, quiet = false } = {}) =>
      new Promise<string | null>((resolve) => {
        setError(null)
        startTransition(async () => {
          let refused: string | null = null
          try {
            const next = await action()
            if (next.ok) {
              setCart(next.data)
              if (open) setIsOpen(true)
            } else refused = next.message
          } catch {
            // The request itself failed: the server answers in Persian, this does not.
            refused = 'ارتباط با سایت برقرار نشد. اینترنتت رو چک کن و دوباره امتحان کن.'
          }
          if (refused && !quiet) setError(refused)
          resolve(refused)
        })
      }),
    [],
  )

  const value = useMemo<CartValue>(
    () => ({
      lines: cart.lines,
      count: cart.count,
      subtotalToman: cart.subtotalToman,
      ready: readFor === ordered && !pending,
      isOpen,
      error,
      add: (variantId, quantity = 1, { quiet = false } = {}) =>
        run(() => addToCartAction({ variantId, quantity }), { open: !quiet, quiet }),
      setQuantity: (key, quantity) => void run(() => setCartQuantityAction({ key, quantity })),
      remove: (key) => void run(() => removeFromCartAction(key)),
      giftNoteFa: cart.giftNoteFa,
      setGiftNote: (note) => run(() => setGiftNoteAction(note), { quiet: true }),
      clear: () => void run(() => clearCartAction()),
      open: () => setIsOpen(true),
      close: () => setIsOpen(false),
    }),
    [cart, readFor, ordered, pending, isOpen, error, run],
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
