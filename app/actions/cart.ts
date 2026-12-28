'use server'

import { z } from 'zod'
import { db } from '@/lib/db'
import { getCart, getOrCreateCart, readCart, type ResolvedCart } from '@/lib/cart'

/**
 * Cart mutations.
 *
 * Every one of these is reachable by a direct POST, not only through the button
 * that renders it — so each validates its own input and re-reads the variant
 * from the database rather than believing anything the caller said about price
 * or availability.
 *
 * They return the whole re-resolved cart so the client never has to guess what
 * the server decided.
 */

const AddInput = z.object({
  variantId: z.string().min(1),
  quantity: z.number().int().min(1).max(99),
})

const UpdateInput = z.object({
  key: z.string().min(1),
  quantity: z.number().int().min(0).max(99),
})

/**
 * Reads the current cart.
 *
 * Called by the provider once on mount rather than from the root layout: the
 * cart depends on cookies, and a layout that reads cookies makes **every** page
 * on the site render on demand. Fetching it here keeps the storefront
 * prerendered and costs one request that nothing is waiting on.
 */
export async function getCartAction(): Promise<ResolvedCart> {
  return getCart()
}

export async function addToCartAction(input: unknown): Promise<ResolvedCart> {
  const { variantId, quantity } = AddInput.parse(input)

  const variant = await db.productVariant.findFirst({
    where: { id: variantId, isActive: true, product: { isActive: true } },
    select: { id: true, stock: true },
  })
  if (!variant) throw new Error('این محصول دیگر در دسترس نیست.')
  if (variant.stock <= 0) throw new Error('این محصول فعلاً ناموجوده.')

  const cartId = await getOrCreateCart()

  const existing = await db.cartItem.findUnique({
    where: { cartId_variantId: { cartId, variantId } },
    select: { quantity: true },
  })

  // Adding again tops up the line, but never past what is in stock.
  const wanted = (existing?.quantity ?? 0) + quantity
  const capped = Math.min(wanted, variant.stock)

  await db.cartItem.upsert({
    where: { cartId_variantId: { cartId, variantId } },
    update: { quantity: capped },
    create: { cartId, variantId, quantity: capped },
  })

  return readCart(cartId)
}

export async function setCartQuantityAction(input: unknown): Promise<ResolvedCart> {
  const { key, quantity } = UpdateInput.parse(input)

  const item = await db.cartItem.findUnique({
    where: { id: key },
    select: { cartId: true, variant: { select: { stock: true } } },
  })
  if (!item) throw new Error('این مورد توی سبد نیست.')

  if (quantity <= 0) {
    await db.cartItem.delete({ where: { id: key } })
  } else {
    await db.cartItem.update({
      where: { id: key },
      data: { quantity: Math.min(quantity, Math.max(item.variant.stock, 0)) },
    })
  }

  return readCart(item.cartId)
}

export async function removeFromCartAction(key: string): Promise<ResolvedCart> {
  const id = z.string().min(1).parse(key)

  const item = await db.cartItem.findUnique({ where: { id }, select: { cartId: true } })
  if (!item) throw new Error('این مورد توی سبد نیست.')

  await db.cartItem.delete({ where: { id } })
  return readCart(item.cartId)
}

export async function clearCartAction(): Promise<ResolvedCart> {
  const cartId = await getOrCreateCart()
  await db.cartItem.deleteMany({ where: { cartId } })
  return readCart(cartId)
}
