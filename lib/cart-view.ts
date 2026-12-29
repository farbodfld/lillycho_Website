/**
 * The cart as the browser sees it.
 *
 * Kept apart from lib/cart.ts because that module imports Prisma and is
 * server-only; client components need these types without dragging the
 * database client into the bundle. The shapes are identical by construction —
 * lib/cart.ts declares its return type as `CartView`.
 */

export interface CartLineView {
  /** Cart item id — the handle used to change or remove a line. */
  key: string
  variantId: string
  quantity: number
  productSlug: string
  productNameFa: string
  imageUrl: string | null
  options: Record<string, string>
  unitPriceToman: number
  lineTotalToman: number
  /** What is actually on the shelf, so the UI can stop at the real ceiling. */
  stock: number
  isDigital: boolean
}

export interface CartView {
  id: string | null
  lines: CartLineView[]
  count: number
  subtotalToman: number
  /** What to write on the gift card. Empty: no card asked for. */
  giftNoteFa: string
}

export const EMPTY_CART_VIEW: CartView = { id: null, lines: [], count: 0, subtotalToman: 0, giftNoteFa: '' }
