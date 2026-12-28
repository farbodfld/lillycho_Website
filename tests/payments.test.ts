import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/lib/db'
import { placeOrderAction, retryPaymentAction } from '@/app/actions/checkout'
import { releaseExpiredOrders } from '@/lib/expiry'
import { settleOpenPayments } from '@/lib/payments'
import { as, visitor } from './context'
import { ageOrder, checkoutForm, cleanUp, formOf, guestWithCart, makeProduct, stockOf } from './fixtures'
import { startZarinpalStub, type VerifyAnswer } from './zarinpal-stub'

let zarinpal: Awaited<ReturnType<typeof startZarinpalStub>>
beforeAll(async () => {
  zarinpal = await startZarinpalStub()
})
beforeEach(() => zarinpal.use())
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})
afterAll(async () => {
  await zarinpal.close()
  await cleanUp()
})

/** A buyer who was sent to the bank and has not come back. */
async function atTheBank(answer: VerifyAnswer) {
  const { variantId } = await makeProduct({ stock: 1 })
  const who = await guestWithCart(variantId)
  const placed = await as(who, async () => placeOrderAction(null, await checkoutForm()))
  const authority = placed.redirect?.split('/').at(-1) ?? ''
  zarinpal.answer(authority, answer)
  const read = () =>
    db.payment.findUniqueOrThrow({ where: { authority }, include: { order: true } })
  const { order } = await read()
  return { who, variantId, authority, read, order, sweep: () => sweep(variantId) }
}
const sweep = (variantId: string) =>
  as(visitor(), () => releaseExpiredOrders({ variantIds: [variantId] }))

describe('a buyer who never comes back from the bank', () => {
  it('has paid: the order becomes PAID instead of being cancelled', async () => {
    const { order, read, variantId, sweep } = await atTheBank('paid')
    await ageOrder(order.orderNumber, 1)
    await sweep()
    expect(await read()).toMatchObject({ status: 'APPROVED', refId: '201', order: { status: 'PAID' } })
    expect(await stockOf(variantId)).toBe(0)
  })

  it('has not paid: the order is cancelled and its stock comes back', async () => {
    const { order, read, variantId, sweep } = await atTheBank('unpaid')
    await ageOrder(order.orderNumber, 1)
    await sweep()
    expect(await read()).toMatchObject({ status: 'FAILED', order: { status: 'CANCELLED' } })
    expect(await stockOf(variantId)).toBe(1)
  })

  it('keeps the order while the gateway does not answer, and asks again later', async () => {
    const { order, read, authority, variantId, sweep } = await atTheBank('silent')
    await ageOrder(order.orderNumber, 1)
    await sweep()
    const held = await read()
    expect(held).toMatchObject({ status: 'PENDING', order: { status: 'PENDING_PAYMENT' } })
    expect(held.order.expiresAt?.getTime()).toBeGreaterThan(Date.now())
    expect(await stockOf(variantId)).toBe(0)

    zarinpal.answer(authority, 'paid')
    await ageOrder(order.orderNumber, 1)
    await sweep()
    expect((await read()).order.status).toBe('PAID')
  })

  it('does not hold stock for ever when the gateway stays away', async () => {
    const { order, read, authority, variantId, sweep } = await atTheBank('down')
    await ageOrder(order.orderNumber, 1)
    await sweep()
    expect((await read()).order.status).toBe('PENDING_PAYMENT')
    await ageOrder(order.orderNumber, 25)
    await sweep()
    expect((await read()).order.status).toBe('CANCELLED')
    expect(await stockOf(variantId)).toBe(1)

    // The money turns up after all: kept, and shown to the admin.
    zarinpal.answer(authority, 'paid')
    await as(visitor(), () => settleOpenPayments({ orderIds: [order.id] }))
    const late = await read()
    expect(late).toMatchObject({ status: 'APPROVED', order: { status: 'CANCELLED' } })
    expect(late.order.attentionNote).toBeTruthy()
  })

  it('is not sent to pay a second time when they press retry', async () => {
    const { who, order, read } = await atTheBank('paid')
    const retried = await as(who, () =>
      retryPaymentAction(null, formOf({ orderNumber: order.orderNumber, key: order.accessToken })),
    )
    expect(retried.redirect ?? '').not.toContain('StartPay')
    expect((await read()).order.status).toBe('PAID')
    expect(await db.payment.count({ where: { orderId: order.id } })).toBe(1)
  })

  it('is settled once, however many sweeps ask at the same moment', async () => {
    const { order, read, variantId, sweep } = await atTheBank('paid')
    await ageOrder(order.orderNumber, 1)
    await Promise.all([sweep(), sweep(), sweep(), sweep()])
    expect((await read()).order).toMatchObject({ status: 'PAID', attentionNote: null })
    expect(await stockOf(variantId)).toBe(0)
  })
})

describe('the ZarinPal driver', () => {
  it('sends what the documentation asks for, in ریال', async () => {
    const { order, authority, sweep } = await atTheBank('paid')
    await ageOrder(order.orderNumber, 1)
    await sweep()
    const [request, verify] = ['request', 'verify'].map((path) =>
      zarinpal.requests.filter((r) => r.path === `/pg/v4/payment/${path}.json`).at(-1),
    )
    expect(request?.body).toEqual({
      merchant_id: '11111111-2222-3333-4444-555555555555',
      amount: order.totalToman * 10,
      currency: 'IRR',
      callback_url: 'http://localhost:3100/api/payment/callback',
      description: expect.stringContaining(order.orderNumber),
    })
    expect(verify?.body).toEqual({
      merchant_id: '11111111-2222-3333-4444-555555555555',
      amount: order.totalToman * 10,
      authority,
    })
  })

  // Our settings being wrong, or being asked to slow down, says nothing about
  // whether this buyer paid.
  it.each([
    ['a wrong merchant id', -10],
    ['an inactive terminal', -11],
    ['too many attempts', -12],
    ['a suspended terminal', -15],
    ['an unexpected error', -52],
    ['a page that is not JSON', 'html'],
  ] as const)('does not take %s for an unpaid order', async (_, answer) => {
    const { order, read, sweep } = await atTheBank(answer)
    await ageOrder(order.orderNumber, 1)
    await sweep()
    expect(await read()).toMatchObject({ status: 'PENDING', order: { status: 'PENDING_PAYMENT' } })
  })

  it('accepts 101, which means it was verified before', async () => {
    const { order, read, sweep } = await atTheBank('verified-before')
    await ageOrder(order.orderNumber, 1)
    await sweep()
    expect((await read()).order.status).toBe('PAID')
  })
})
