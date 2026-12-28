import 'server-only'
import { cookies } from 'next/headers'
import { randomUUID } from 'node:crypto'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth/dal'
import { EMPTY_CART_VIEW, type CartLineView, type CartView } from '@/lib/cart-view'

/**
 * The cart, on the server.
 *
 * The browser only ever names a **variant id and a quantity**. Prices, stock
 * and totals are read from the database every time, and recomputed again inside
 * the order transaction. Nothing a client sends is trusted as money, because a
 * cart that trusts the client is a cart that sells chocolate for one toman.
 *
 * A signed-out visitor gets a cart keyed by an opaque cookie; signing in merges
 * it into their account cart rather than throwing it away.
 */

const GUEST_COOKIE = 'lillycho.cart'
const GUEST_COOKIE_MAX_AGE = 60 * 60 * 24 * 60

export type { CartLineView as CartLine, CartView as ResolvedCart } from '@/lib/cart-view'
export { EMPTY_CART_VIEW as EMPTY_CART } from '@/lib/cart-view'

const CART_INCLUDE = {
  items: {
    orderBy: { createdAt: 'asc' },
    include: {
      variant: {
        include: {
          product: { include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 } } },
        },
      },
    },
  },
} as const

type CartRow = Awaited<ReturnType<typeof db.cart.findFirstOrThrow<{ include: typeof CART_INCLUDE }>>>

function resolve(cart: CartRow | null): CartView {
  if (!cart) return EMPTY_CART_VIEW

  const lines: CartLineView[] = cart.items.map((item) => {
    const { variant } = item
    // Never let a line exceed what is actually on the shelf, even if it was
    // added when there was more.
    const quantity = Math.min(item.quantity, Math.max(variant.stock, 0))
    return {
      key: item.id,
      variantId: variant.id,
      quantity,
      productSlug: variant.product.slug,
      productNameFa: variant.product.nameFa,
      imageUrl: variant.product.images[0]?.url ?? null,
      options: (variant.options ?? {}) as Record<string, string>,
      unitPriceToman: variant.priceToman,
      lineTotalToman: variant.priceToman * quantity,
      stock: variant.stock,
      isDigital: variant.product.isDigital,
    }
  })

  return {
    id: cart.id,
    lines,
    count: lines.reduce((sum, line) => sum + line.quantity, 0),
    subtotalToman: lines.reduce((sum, line) => sum + line.lineTotalToman, 0),
  }
}

/** Reads the cart without creating one. Safe to call while rendering. */
export async function getCart(): Promise<CartView> {
  const session = await getSession()
  const jar = await cookies()
  const token = jar.get(GUEST_COOKIE)?.value

  if (session?.user) {
    const merged = await mergeGuestCart(session.user.id, token)
    return resolve(merged)
  }

  if (!token) return EMPTY_CART_VIEW
  const cart = await db.cart.findUnique({ where: { token }, include: CART_INCLUDE })
  return resolve(cart)
}

/**
 * Finds or creates the cart to write into. Only call from a Server Action —
 * it sets a cookie, which a render pass is not allowed to do.
 */
export async function getOrCreateCart(): Promise<string> {
  const session = await getSession()

  if (session?.user) {
    const existing = await db.cart.findUnique({ where: { userId: session.user.id } })
    if (existing) return existing.id
    const created = await db.cart.create({ data: { userId: session.user.id } })
    return created.id
  }

  const jar = await cookies()
  const token = jar.get(GUEST_COOKIE)?.value

  if (token) {
    const existing = await db.cart.findUnique({ where: { token } })
    if (existing) return existing.id
  }

  const fresh = randomUUID()
  const created = await db.cart.create({ data: { token: fresh } })
  jar.set(GUEST_COOKIE, fresh, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: GUEST_COOKIE_MAX_AGE,
    path: '/',
  })
  return created.id
}

/**
 * Moves a guest cart into the account on sign-in.
 *
 * Quantities are added together rather than overwritten: someone who put two
 * boxes in before signing in and had one there already meant to buy three.
 */
async function mergeGuestCart(userId: string, token?: string): Promise<CartRow | null> {
  const userCart = await db.cart.findUnique({ where: { userId }, include: CART_INCLUDE })
  if (!token) return userCart

  const guestCart = await db.cart.findUnique({ where: { token }, include: CART_INCLUDE })
  if (!guestCart || guestCart.items.length === 0) {
    if (guestCart) await db.cart.delete({ where: { id: guestCart.id } })
    return userCart
  }

  const targetId = userCart?.id ?? (await db.cart.create({ data: { userId } })).id

  for (const item of guestCart.items) {
    await db.cartItem.upsert({
      where: { cartId_variantId: { cartId: targetId, variantId: item.variantId } },
      update: { quantity: { increment: item.quantity } },
      create: { cartId: targetId, variantId: item.variantId, quantity: item.quantity },
    })
  }

  await db.cart.delete({ where: { id: guestCart.id } })
  return db.cart.findUnique({ where: { id: targetId }, include: CART_INCLUDE })
}

/** Re-reads a cart by id, for returning the new state from an action. */
export async function readCart(cartId: string): Promise<CartView> {
  const cart = await db.cart.findUnique({ where: { id: cartId }, include: CART_INCLUDE })
  return resolve(cart)
}

export async function clearGuestCookie() {
  const jar = await cookies()
  jar.delete(GUEST_COOKIE)
}
