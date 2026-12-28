import { randomUUID } from 'node:crypto'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/lib/db'
import { placeOrderAction, uploadReceiptAction } from '@/app/actions/checkout'
import { reviewPaymentAction, setOrderStatusAction } from '@/app/actions/admin-orders'
import { updateVariantAction } from '@/app/actions/admin-products'
import { GET as zarinpalCallback } from '@/app/api/payment/zarinpal/callback/route'
import { as, visitor, type Visitor } from './context'
import {
  ageOrder, checkoutForm, cleanUp, formOf, guestWithCart, makeCoupon, makeProduct, makeUser,
  orderNumberIn, receiptFile, stockOf,
} from './fixtures'

afterAll(cleanUp)
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const buy = async (who: Visitor, extra: Record<string, string> = {}) => {
  const form = await checkoutForm(extra)
  return as(who, () => placeOrderAction({} as never, form))
}

const keyIn = (redirect?: string) => new URL(redirect ?? '/', 'http://x').searchParams.get('key') ?? ''

/** Turns the ZarinPal driver on, with `answer` standing in for the gateway. */
function useGateway(answer: (path: string) => object | Error) {
  vi.stubEnv('PAYMENT_DRIVER', 'zarinpal')
  vi.stubEnv('ZARINPAL_MERCHANT_ID', 'test-merchant')
  vi.stubGlobal('fetch', async (input: string | URL) => {
    const reply = answer(new URL(String(input)).pathname)
    if (reply instanceof Error) throw reply
    return Response.json(reply, { status: 'status' in reply ? Number(reply.status) : 200 })
  })
}
const started = (authority: string) => ({ data: { code: 100, authority }, errors: [] })
const comeBack = async (authority: string, status = 'OK') => {
  const { NextRequest } = await import('next/server')
  return as(visitor(), () =>
    zarinpalCallback(
      new NextRequest(`http://localhost:3100/api/payment/zarinpal/callback?Authority=${authority}&Status=${status}`),
    ),
  )
}

const orderBy = (orderNumber: string) =>
  db.order.findUniqueOrThrow({ where: { orderNumber }, include: { payments: true } })

const setStatus = async (orderId: string, status: string) => {
  const admin = await makeUser('admin')
  return as(admin.visitor, () => setOrderStatusAction({}, formOf({ orderId, status })))
}

describe('a. coupon limits', () => {
  it('lets only one of five simultaneous orders use a one-use coupon', async () => {
    const { variantId } = await makeProduct({ stock: 20 })
    const couponCode = await makeCoupon(1)
    const buyers = await Promise.all(Array.from({ length: 5 }, () => guestWithCart(variantId)))

    await Promise.all(buyers.map((who) => buy(who, { couponCode })))

    expect(await db.order.count({ where: { couponCode } })).toBe(1)
    expect((await db.coupon.findUniqueOrThrow({ where: { code: couponCode } })).usedCount).toBe(1)
    expect(await stockOf(variantId)).toBe(19)
  })

  it('gives the use back when an unpaid order is cancelled', async () => {
    const { variantId } = await makeProduct()
    const couponCode = await makeCoupon(1)
    const placed = await buy(await guestWithCart(variantId), { couponCode })
    const order = await orderBy(orderNumberIn(placed.redirect) as string)

    await setStatus(order.id, 'CANCELLED')

    expect((await db.coupon.findUniqueOrThrow({ where: { code: couponCode } })).usedCount).toBe(0)
    expect(orderNumberIn((await buy(await guestWithCart(variantId), { couponCode })).redirect)).toBeTruthy()
  })
})

describe('b. gateway failure at checkout', () => {
  it('sends the buyer to the saved order, with a payment row waiting', async () => {
    useGateway(() => new Error('connect ETIMEDOUT'))
    const { variantId } = await makeProduct()

    const placed = await buy(await guestWithCart(variantId))

    const orderNumber = orderNumberIn(placed.redirect)
    expect(orderNumber).toBeTruthy()
    expect(placed.redirect).toContain('payment=not-started')
    const order = await orderBy(orderNumber as string)
    expect(order.status).toBe('PENDING_PAYMENT')
    expect(order.payments).toHaveLength(1)
    expect(order.payments[0].status).toBe('PENDING')
  })
})

describe('c. unpaid orders', () => {
  it('give their stock to the next buyer once the time is up', async () => {
    const { variantId } = await makeProduct({ stock: 1 })
    const first = orderNumberIn((await buy(await guestWithCart(variantId))).redirect) as string
    const waiting = await guestWithCart(variantId)

    expect(orderNumberIn((await buy(waiting)).redirect)).toBeUndefined()
    await ageOrder(first, 25)
    expect(orderNumberIn((await buy(waiting)).redirect)).toBeTruthy()

    expect((await orderBy(first)).status).toBe('CANCELLED')
    expect(await stockOf(variantId)).toBe(0)
  })

  it('never expire while a receipt is under review', async () => {
    const { variantId } = await makeProduct({ stock: 1 })
    const who = await guestWithCart(variantId)
    const placed = await buy(who)
    const orderNumber = orderNumberIn(placed.redirect) as string
    await as(who, () =>
      uploadReceiptAction({} as never, formOf({ orderNumber, key: keyIn(placed.redirect), receipt: receiptFile() })),
    )
    await ageOrder(orderNumber, 100)

    await buy(await guestWithCart(variantId))

    expect((await orderBy(orderNumber)).status).toBe('PAYMENT_REVIEW')
    expect(await stockOf(variantId)).toBe(0)
  })
})

describe('d. storefront pages after a stock change', () => {
  it('refreshes product, category and home after an order, a cancel and an admin edit', async () => {
    const { variantId, slug } = await makeProduct()
    const pages = ['/', '/category/chocolates', `/product/${slug}`]
    const buyer = await guestWithCart(variantId)
    const orderNumber = orderNumberIn((await buy(buyer)).redirect) as string
    expect(buyer.revalidated).toEqual(expect.arrayContaining(pages))

    const admin = await makeUser('admin')
    const { id } = await orderBy(orderNumber)
    await as(admin.visitor, () => setOrderStatusAction({}, formOf({ orderId: id, status: 'CANCELLED' })))
    expect(admin.visitor.revalidated).toEqual(expect.arrayContaining(pages))

    const editor = await makeUser('admin')
    await as(editor.visitor, () =>
      updateVariantAction({}, formOf({ variantId, priceToman: '90000', stock: '2', isActive: 'on' })),
    )
    expect(editor.visitor.revalidated).toEqual(expect.arrayContaining(pages))
  })
})

describe('f. payments for orders that are already closed', () => {
  it('refuses to approve a receipt once the order is cancelled and restocked', async () => {
    const { variantId } = await makeProduct({ stock: 1 })
    const who = await guestWithCart(variantId)
    const placed = await buy(who)
    const orderNumber = orderNumberIn(placed.redirect) as string
    await as(who, () =>
      uploadReceiptAction({} as never, formOf({ orderNumber, key: keyIn(placed.redirect), receipt: receiptFile() })),
    )
    const order = await orderBy(orderNumber)
    await setStatus(order.id, 'CANCELLED')

    const admin = await makeUser('admin')
    const review = await as(admin.visitor, () =>
      reviewPaymentAction({}, formOf({ paymentId: order.payments[0].id, decision: 'approve' })),
    )

    expect(review.value?.error).toBeTruthy()
    expect((await orderBy(orderNumber)).status).toBe('CANCELLED')
    expect(await stockOf(variantId)).toBe(1)
  })

  it('records and flags gateway money that arrives for a cancelled order', async () => {
    const authority = `A${randomUUID()}`
    useGateway((path) =>
      path.includes('verify') ? { data: { code: 100, ref_id: 987 }, errors: [] } : started(authority),
    )
    const { variantId } = await makeProduct()
    const user = await makeUser()
    await db.cart.create({ data: { userId: user.id, items: { create: { variantId, quantity: 1 } } } })
    await buy(user.visitor)
    const { order } = await db.payment.findUniqueOrThrow({ where: { authority }, include: { order: true } })
    await setStatus(order.id, 'CANCELLED')

    await comeBack(authority)

    const after = await orderBy(order.orderNumber)
    expect(after.status).toBe('CANCELLED')
    expect(after.payments[0]).toMatchObject({ status: 'APPROVED', refId: '987' })
    expect((after as { attentionNote?: string | null }).attentionNote).toBeTruthy()
  })
})

describe('g. verifying with the gateway', () => {
  it('keeps the payment open when the gateway cannot be reached, then completes it', async () => {
    const authority = `A${randomUUID()}`
    let verify: () => object | Error = () => new Error('ECONNRESET')
    useGateway((path) => {
      return path.includes('verify') ? verify() : started(authority)
    })
    const { variantId } = await makeProduct()
    await buy(await guestWithCart(variantId))
    const payment = () => db.payment.findUniqueOrThrow({ where: { authority }, include: { order: true } })

    // The connection drops: the buyer still lands on their order.
    const dropped = await comeBack(authority)
    expect(dropped.threw).toBeUndefined()
    expect((await payment()).status).toBe('PENDING')

    // The gateway is up but broken: that is not a "no" either.
    verify = () => ({ status: 503, errors: { message: 'Service Unavailable' } })
    await comeBack(authority)
    expect((await payment()).status).toBe('PENDING')

    verify = () => ({ data: { code: 100, ref_id: 55 }, errors: [] })
    await comeBack(authority)
    expect(await payment()).toMatchObject({ status: 'APPROVED', order: { status: 'PAID' } })
  })

  it('marks it failed when the gateway itself says no', async () => {
    const authority = `A${randomUUID()}`
    useGateway((path) =>
      path.includes('verify')
        ? { data: [], errors: { code: -51, message: 'Session is not valid' } }
        : started(authority),
    )
    const { variantId } = await makeProduct()
    await buy(await guestWithCart(variantId))
    await comeBack(authority)
    expect((await db.payment.findUniqueOrThrow({ where: { authority } })).status).toBe('FAILED')
  })
})

describe('h. digital products', () => {
  it('cannot be ordered by a guest', async () => {
    const { variantId } = await makeProduct({ digital: true })
    const placed = await buy(await guestWithCart(variantId))
    expect(placed.redirect).toBeUndefined()
    expect(placed.threw).toBeUndefined()
    expect(await db.orderItem.count({ where: { variantId } })).toBe(0)
  })

  it('can be ordered by a signed-in customer', async () => {
    const { variantId } = await makeProduct({ digital: true })
    const user = await makeUser()
    await db.cart.create({ data: { userId: user.id, items: { create: { variantId, quantity: 1 } } } })
    expect(orderNumberIn((await buy(user.visitor)).redirect)).toBeTruthy()
  })
})
