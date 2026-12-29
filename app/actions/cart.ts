'use server'

import { after } from 'next/server'
import type { CartView } from '@/lib/cart-view'
import { currentShopper } from '@/lib/cart'
import { countEvent } from '@/lib/counts'
import { guarded } from '@/lib/guarded'
import { releaseExpiredOrders } from '@/lib/expiry'
import { ok, type Result } from '@/lib/result'
import {
  addToCart,
  clearCart,
  readCart,
  removeFromCart,
  setCartQuantity,
  setGiftNote,
} from '@/lib/shop/cart'

/**
 * The cart, as the browser reaches it.
 *
 * Every one of these is reachable by a direct POST. They only work out who is
 * asking; lib/shop/cart.ts validates the input and decides what is allowed.
 * They return the whole re-read cart, so the client never has to guess.
 */

/**
 * Called once per page load rather than from the root layout: the cart depends
 * on cookies, and a layout that reads cookies makes **every** page render on
 * demand.
 *
 * It is also what notices unpaid orders whose time is up, after answering: a
 * sold-out page offers no way to checkout, so checkout alone would leave the
 * last box locked until the daily cron.
 */
export async function getCartAction(): Promise<Result<CartView>> {
  return guarded('cart', async () => {
    after(() => releaseExpiredOrders())
    return ok(await readCart(await currentShopper()))
  })
}

export async function addToCartAction(input: unknown): Promise<Result<CartView>> {
  return guarded('cart', async () => {
    const shopper = await currentShopper({ remember: true })
    const cart = await addToCart(shopper, input)
    const { variantId } = (input ?? {}) as { variantId?: unknown }
    const line = cart.ok && cart.data.lines.find((item) => item.variantId === variantId)
    if (line) after(() => countEvent('cart.add', line.productSlug))
    return cart
  })
}

export async function setCartQuantityAction(input: unknown): Promise<Result<CartView>> {
  return guarded('cart', async () => setCartQuantity(await currentShopper(), input))
}

export async function removeFromCartAction(key: unknown): Promise<Result<CartView>> {
  return guarded('cart', async () => removeFromCart(await currentShopper(), key))
}

export async function setGiftNoteAction(note: unknown): Promise<Result<CartView>> {
  return guarded('cart', async () => setGiftNote(await currentShopper({ remember: true }), note))
}

export async function clearCartAction(): Promise<Result<CartView>> {
  return guarded('cart', async () => clearCart(await currentShopper()))
}
