import { toPersianDigits } from '@/lib/format'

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
  /** The fewest of this product an order needs, over all of its variants. */
  minQuantity: number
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

type Counted = Pick<CartLineView, 'productSlug' | 'quantity'>

/** How many of a product are in the cart, whichever variant. */
export const countOf = (lines: Counted[], productSlug: string) =>
  lines.reduce((sum, line) => (line.productSlug === productSlug ? sum + line.quantity : sum), 0)

/** How many to add at once so that the product can be ordered. */
export const firstQuantity = (lines: Counted[], product: { slug: string; minQuantity: number }) =>
  Math.max(1, product.minQuantity - countOf(lines, product.slug))

/** What stands in the way of an order, in Persian: too few of a product. */
export function tooFew(lines: (Counted & Pick<CartLineView, 'productNameFa' | 'minQuantity'>)[]): string | null {
  const line = lines.find((item) => countOf(lines, item.productSlug) < item.minQuantity)
  return line
    ? `«${line.productNameFa}» رو حداقل ${toPersianDigits(line.minQuantity)} تا می‌شه سفارش داد. الان ${toPersianDigits(countOf(lines, line.productSlug))} تا توی سبدته.`
    : null
}
