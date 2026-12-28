import 'server-only'

/**
 * Who is asking.
 *
 * The functions in lib/shop take this as their first argument and check every
 * permission against it themselves. They know nothing about cookies, forms or
 * React: a page, a Server Action or anything else that can say who the shopper
 * is calls the same function and gets the same answer.
 *
 * Build it from the request on the server (`currentShopper` in lib/cart.ts),
 * never from something the caller sent.
 */
export interface Shopper {
  userId: string | null
  /** The opaque token of a signed-out visitor's cart. */
  cartToken: string | null
  ip: string
}
