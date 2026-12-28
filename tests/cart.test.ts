import { randomBytes, randomUUID } from 'node:crypto'
import { afterAll, describe, expect, it } from 'vitest'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { getCart } from '@/lib/cart'
import { addToCartAction, removeFromCartAction, setCartQuantityAction } from '@/app/actions/cart'
import { as, visitor } from './context'
import { cleanUp, guestWithCart, makeProduct, makeUser } from './fixtures'

afterAll(cleanUp)

const itemOf = (variantId: string) => db.cartItem.findFirst({ where: { variantId } })

describe('e. errors a customer can read', () => {
  it('answers with a Persian message instead of throwing', async () => {
    const { variantId } = await makeProduct({ stock: 0 })
    const who = visitor()
    for (const task of [
      () => addToCartAction({ variantId, quantity: 1 }),
      () => addToCartAction({ variantId: 'nope', quantity: 1 }),
      () => addToCartAction('garbage'),
      () => setCartQuantityAction({ key: 'nope', quantity: 2 }),
      () => removeFromCartAction('nope'),
    ]) {
      const { value, threw } = await as(who, task as () => Promise<unknown>)
      expect(threw).toBeUndefined()
      expect(value).toMatchObject({ ok: false, message: expect.stringMatching(/[\u0600-\u06ff]/) })
    }
  })
})

describe('i. merging a guest cart at sign-in', () => {
  it('adds the quantities exactly once, however many reads happen at the same time', async () => {
    const { variantId } = await makeProduct({ stock: 50 })
    const user = await makeUser()
    const username = `t_${randomBytes(6).toString('hex')}`
    const password = randomBytes(12).toString('hex')
    await db.user.update({ where: { id: user.id }, data: { username, displayUsername: username } })
    await db.account.create({
      data: {
        id: randomUUID(),
        accountId: user.id,
        providerId: 'credential',
        userId: user.id,
        password: await (await auth.$context).password.hash(password),
      },
    })
    await db.cart.create({ data: { userId: user.id, items: { create: { variantId, quantity: 1 } } } })
    const guest = await guestWithCart(variantId, 2)
    const cart = guest.cookies.get('lillycho.cart') as string

    const response = await auth.handler(
      new Request('http://localhost:3100/api/auth/sign-in/username', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'http://localhost:3100',
          cookie: `lillycho.cart=${cart}`,
          'x-forwarded-for': guest.ip,
        },
        body: JSON.stringify({ username, password }),
      }),
    )
    expect(response.status).toBe(200)

    user.visitor.cookies.set('lillycho.cart', cart)
    await Promise.all(Array.from({ length: 6 }, () => as(user.visitor, getCart)))

    const items = await db.cartItem.findMany({ where: { variantId } })
    expect(items.map((item) => item.quantity)).toEqual([3])
  })
})

describe('j. cart ownership', () => {
  it("does not let a visitor change or remove another visitor's item", async () => {
    const { variantId } = await makeProduct()
    const other = await makeProduct()
    await guestWithCart(variantId, 2)
    const stranger = await guestWithCart(other.variantId)
    const key = (await itemOf(variantId))?.id as string

    await as(stranger, () => setCartQuantityAction({ key, quantity: 1 }))
    expect((await itemOf(variantId))?.quantity).toBe(2)
    await as(stranger, () => removeFromCartAction(key))
    expect((await itemOf(variantId))?.quantity).toBe(2)
  })
})
