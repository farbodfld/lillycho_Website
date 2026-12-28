import 'server-only'
import { cookies, headers } from 'next/headers'
import { randomUUID } from 'node:crypto'
import { getSession } from '@/lib/auth/dal'
import { readCart } from '@/lib/shop/cart'
import type { Shopper } from '@/lib/shop/shopper'

/**
 * Who is shopping, read from the request.
 *
 * This is the only part of the cart that knows about cookies; what a shopper
 * may do with their cart is in lib/shop/cart.ts. A signed-out visitor is known
 * by an opaque cookie, and signing in moves that cart into the account once
 * (the session hook in lib/auth.ts).
 */
export const GUEST_COOKIE = 'lillycho.cart'
const GUEST_COOKIE_MAX_AGE = 60 * 60 * 24 * 60

/** Vercel overwrites this header, so there the first entry is the visitor. */
const ipFrom = (list: Headers) => list.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown'

/**
 * `remember` gives a new visitor a cart cookie. Only from a Server Action:
 * rendering a page is not allowed to set one.
 */
export async function currentShopper(options: { remember?: boolean } = {}): Promise<Shopper> {
  const [session, jar, list] = await Promise.all([getSession(), cookies(), headers()])
  const userId = session?.user?.id ?? null
  let cartToken = jar.get(GUEST_COOKIE)?.value ?? null

  if (options.remember && !userId && !cartToken) {
    cartToken = randomUUID()
    jar.set(GUEST_COOKIE, cartToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: GUEST_COOKIE_MAX_AGE,
      path: '/',
    })
  }
  return { userId, cartToken, ip: ipFrom(list) }
}

/** Reads the cart without creating one. Safe to call while rendering. */
export const getCart = async () => readCart(await currentShopper())
