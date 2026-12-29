import 'server-only'
import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { EMPTY_CART_VIEW, type CartLineView, type CartView } from '@/lib/cart-view'
import { fail, ok, type Result } from '@/lib/result'
import { checkStock } from '@/lib/shop/products'
import { shownPhoto } from '@/lib/catalog-types'
import type { Shopper } from '@/lib/shop/shopper'
import { invalid } from '@/lib/validation'

/**
 * The cart.
 *
 * A caller only ever names a **variant id and a quantity**. Prices, stock and
 * totals are read from the database every time, and recomputed again inside
 * the order transaction. Every query is scoped to the shopper's own cart, so
 * an item id from someone else's cart simply does not exist here.
 */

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
} satisfies Prisma.CartInclude

type CartRow = Prisma.CartGetPayload<{ include: typeof CART_INCLUDE }>

export const MAX_QUANTITY = 99
export const GIFT_NOTE_MAX = 300
const NOT_IN_CART = 'این مورد توی سبدت نیست.'
const SOLD_OUT = 'این محصول فعلاً ناموجوده.'

function toView(cart: CartRow | null): CartView {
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
      imageUrl: variant.product.images[0] ? shownPhoto(variant.product.images[0]).url : null,
      options: (variant.options ?? {}) as Record<string, string>,
      unitPriceToman: variant.priceToman,
      lineTotalToman: variant.priceToman * quantity,
      stock: variant.stock,
      isDigital: variant.product.isDigital,
      minQuantity: variant.product.isDigital ? 1 : variant.product.minQuantity,
    }
  })

  return {
    id: cart.id,
    lines,
    count: lines.reduce((sum, line) => sum + line.quantity, 0),
    subtotalToman: lines.reduce((sum, line) => sum + line.lineTotalToman, 0),
    giftNoteFa: cart.giftNoteFa ?? '',
  }
}

/** Which cart is this shopper's. Null for a visitor who has none yet. */
function ownCart(shopper: Shopper): { userId: string } | { token: string } | null {
  if (shopper.userId) return { userId: shopper.userId }
  return shopper.cartToken ? { token: shopper.cartToken } : null
}

export async function readCart(shopper: Shopper): Promise<CartView> {
  const where = ownCart(shopper)
  return where ? toView(await db.cart.findUnique({ where, include: CART_INCLUDE })) : EMPTY_CART_VIEW
}

const AddInput = z.object({
  variantId: z.string().min(1).max(100),
  quantity: z.number().int().min(1).max(MAX_QUANTITY),
})

/** Access to a course is bought once, however many are on the shelf. */
const canHave = ({ stock, isDigital }: { stock: number; isDigital: boolean }) =>
  isDigital ? Math.min(stock, 1) : stock

/** Adding again tops up the line, but never past what is in stock. */
export async function addToCart(shopper: Shopper, input: unknown): Promise<Result<CartView>> {
  const parsed = AddInput.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)
  const { variantId, quantity } = parsed.data

  const where = ownCart(shopper)
  if (!where) return fail('سبد خریدت پیدا نشد. صفحه رو تازه کن.')

  // Someone is waiting for the drawer to open, and every query is a round trip
  // to the database's region, so what can be asked together is.
  const findCart = () =>
    db.cart.findUnique({
      where,
      select: { id: true, items: { where: { variantId }, select: { quantity: true } } },
    })
  const [variant, found] = await Promise.all([checkStock(variantId), findCart()])
  if (!variant.ok) return variant
  if (!variant.data) return fail('این محصول دیگه در دسترس نیست.')
  const stock = canHave(variant.data)
  if (stock <= 0) return fail(SOLD_OUT)

  let cart = found
  if (!cart) {
    // Two first taps at once make one cart, not an error.
    await db.cart.createMany({ data: where, skipDuplicates: true })
    cart = await findCart()
  }
  if (!cart) throw new Error('The cart was not created.')

  const cartId = cart.id
  const capped = Math.min((cart.items[0]?.quantity ?? 0) + quantity, stock, MAX_QUANTITY)
  await db.cartItem.upsert({
    where: { cartId_variantId: { cartId, variantId } },
    update: { quantity: capped },
    create: { cartId, variantId, quantity: capped },
  })

  return ok(await readCart(shopper))
}

/** Keeps the text for the gift card until the order takes it. Empty: no card. */
export async function setGiftNote(shopper: Shopper, note: unknown): Promise<Result<CartView>> {
  const parsed = z.string().trim().max(GIFT_NOTE_MAX, 'متن کارت بلنده.').safeParse(note)
  if (!parsed.success) return invalid(parsed.error)
  const where = ownCart(shopper)
  if (!where) return fail('سبد خریدت پیدا نشد. صفحه رو تازه کن.')
  const giftNoteFa = parsed.data || null
  await db.cart.upsert({ where, update: { giftNoteFa }, create: { ...where, giftNoteFa } })
  return ok(await readCart(shopper))
}

const UpdateInput = z.object({
  key: z.string().min(1).max(100),
  quantity: z.number().int().min(0).max(MAX_QUANTITY),
})

export async function setCartQuantity(shopper: Shopper, input: unknown): Promise<Result<CartView>> {
  const parsed = UpdateInput.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)
  const { key, quantity } = parsed.data
  if (quantity === 0) return removeFromCart(shopper, key)

  const cart = ownCart(shopper)
  const item = cart
    ? await db.cartItem.findFirst({
        where: { id: key, cart },
        select: { variant: { select: { stock: true, product: { select: { isDigital: true } } } } },
      })
    : null
  if (!item) return fail(NOT_IN_CART)
  const stock = canHave({ stock: item.variant.stock, isDigital: item.variant.product.isDigital })
  if (stock <= 0) return fail(SOLD_OUT)

  await db.cartItem.updateMany({
    where: { id: key },
    data: { quantity: Math.min(quantity, stock) },
  })
  return ok(await readCart(shopper))
}

export async function removeFromCart(shopper: Shopper, key: unknown): Promise<Result<CartView>> {
  const parsed = z.string().min(1).max(100).safeParse(key)
  if (!parsed.success) return invalid(parsed.error)

  const cart = ownCart(shopper)
  if (!cart) return fail(NOT_IN_CART)
  const { count } = await db.cartItem.deleteMany({ where: { id: parsed.data, cart } })
  return count === 1 ? ok(await readCart(shopper)) : fail(NOT_IN_CART)
}

export async function clearCart(shopper: Shopper): Promise<Result<CartView>> {
  const cart = ownCart(shopper)
  if (cart) await db.cartItem.deleteMany({ where: { cart } })
  return ok(await readCart(shopper))
}

/** Lowers every line to what is on the shelf, after checkout found too little. */
export async function fitCartToStock(cartId: string) {
  const items = await db.cartItem.findMany({
    where: { cartId },
    select: { id: true, quantity: true, variant: { select: { stock: true } } },
  })
  for (const item of items) {
    if (item.variant.stock > 0 && item.quantity > item.variant.stock) {
      await db.cartItem.updateMany({
        where: { id: item.id },
        data: { quantity: item.variant.stock },
      })
    }
  }
}

/**
 * Moves a guest cart into the account. Called once, when a session is created.
 *
 * Quantities are added together rather than overwritten: someone who put two
 * boxes in before signing in and had one there already meant to buy three.
 * Taking the token off the guest cart is what claims it, so of two sign-ins at
 * the same moment only one moves the items.
 */
export async function mergeGuestCart(userId: string, token: string) {
  const guest = await db.cart.findUnique({ where: { token }, select: { id: true, giftNoteFa: true } })
  if (!guest) return

  await db.$transaction(
    async (tx) => {
      const claimed = await tx.cart.updateMany({
        where: { id: guest.id, token },
        data: { token: null },
      })
      if (claimed.count !== 1) return

      const items = await tx.cartItem.findMany({ where: { cartId: guest.id } })
      const note = guest.giftNoteFa ? { giftNoteFa: guest.giftNoteFa } : {}
      if (items.length || guest.giftNoteFa) {
        const own = await tx.cart.upsert({ where: { userId }, update: note, create: { userId, ...note } })
        for (const { variantId, quantity } of items) {
          await tx.cartItem.upsert({
            where: { cartId_variantId: { cartId: own.id, variantId } },
            update: { quantity: { increment: quantity } },
            create: { cartId: own.id, variantId, quantity },
          })
        }
      }
      await tx.cart.delete({ where: { id: guest.id } })
    },
    { timeout: 20_000, maxWait: 10_000 },
  )
}
