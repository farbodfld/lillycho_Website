import { afterAll, describe, expect, it } from 'vitest'
import type { OrderStatus, PaymentProvider, PaymentStatus } from '@prisma/client'
import { db } from '@/lib/db'
import { placeOrderAction } from '@/app/actions/checkout'
import { isTestOrder, salesTotals } from '@/lib/shop/sales'
import { as } from './context'
import { checkoutForm, cleanUp, guestWithCart, makeProduct, orderNumberIn } from './fixtures'

afterAll(cleanUp)

type Try = [PaymentProvider, PaymentStatus]

/** Places an order, gives it these payments, and returns its share of each total, 0 or 1. */
async function sold(tries: Try[], status: OrderStatus = 'PAID') {
  const { variantId } = await makeProduct()
  const who = await guestWithCart(variantId)
  const form = await checkoutForm()
  const { redirect } = await as(who, () => placeOrderAction(null, form))
  const orderNumber = orderNumberIn(redirect) as string
  const { id, totalToman } = await db.order.findUniqueOrThrow({ where: { orderNumber } })
  await db.payment.deleteMany({ where: { orderId: id } })
  await db.payment.createMany({
    data: tries.map(([provider, state]) => ({ orderId: id, provider, status: state, amountToman: totalToman })),
  })
  await db.order.update({ where: { id }, data: { status } })
  const { real, test } = await salesTotals({ id })
  const payments = await db.payment.findMany({ where: { orderId: id } })
  expect(totalToman).toBeGreaterThan(0)
  return {
    real: real / totalToman,
    test: test / totalToman,
    marked: isTestOrder(payments),
  }
}

describe('the sales total', () => {
  it('keeps an order paid at the mock gateway out of the real sales', async () => {
    expect(await sold([['MOCK', 'APPROVED']])).toEqual({ real: 0, test: 1, marked: true })
    expect(await sold([['MOCK', 'FAILED'], ['MOCK', 'APPROVED']], 'SHIPPED')).toEqual({ real: 0, test: 1, marked: true })
  })

  it('counts a failed mock try followed by an approved card transfer as a real sale', async () => {
    expect(await sold([['MOCK', 'FAILED'], ['CARD_TO_CARD', 'APPROVED']])).toEqual({ real: 1, test: 0, marked: false })
  })

  it('counts nothing before a payment is approved', async () => {
    const waiting: Try[] = [['MOCK', 'FAILED'], ['CARD_TO_CARD', 'AWAITING_REVIEW']]
    expect(await sold(waiting, 'PAYMENT_REVIEW')).toEqual({ real: 0, test: 0, marked: true })
  })
})
