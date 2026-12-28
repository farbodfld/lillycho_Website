import { NextResponse } from 'next/server'
import { z } from 'zod'
import { isDemo } from '@/lib/app-env'
import { db } from '@/lib/db'
import { releaseExpiredOrders } from '@/lib/expiry'
import { orderPath } from '@/lib/order-access'
import { SILENCE_MS } from '@/lib/payment/mock'
import { textField } from '@/lib/validation'

const Choice = z.enum(['pay', 'cancel', 'fail', 'silent', 'close', 'skip-wait'])

/**
 * What the visitor made the pretend bank do. This only writes to the bank's own
 * record and then sends the browser wherever a bank would; the shop finds out
 * through the same callback, verification and expiry as with a real one.
 *
 * A plain form post answered by a redirect, not a Server Action: a bank sends
 * the whole browser back, and the callback has to work that way.
 */
export async function POST(request: Request) {
  const notFound = () => new NextResponse(null, { status: 404 })
  if (!isDemo()) return notFound()
  const go = (path: string) => NextResponse.redirect(new URL(path, request.url), 303)
  const formData = await request.formData()
  const authority = textField(formData, 'authority')
  const choice = Choice.safeParse(textField(formData, 'choice'))
  const payment = await db.payment.findUnique({ where: { authority }, include: { order: true } })
  if (payment?.provider !== 'MOCK' || !choice.success) return notFound()

  if (choice.data === 'skip-wait') {
    // Half an hour passes, for this order only; then the usual sweep runs.
    await db.order.updateMany({
      where: { id: payment.orderId, status: 'PENDING_PAYMENT' },
      data: { expiresAt: new Date() },
    })
    await releaseExpiredOrders({ orderIds: [payment.orderId] })
    return go(orderPath(payment.order))
  }

  if (['pay', 'silent', 'close'].includes(choice.data)) {
    await db.mockBankPayment.update({
      where: { authority },
      data: {
        paid: true,
        silentUntil: choice.data === 'silent' ? new Date(Date.now() + SILENCE_MS) : null,
      },
    })
  }
  // The buyer is gone: no way back to the shop, so no callback.
  if (choice.data === 'close') return go(`/mock-gateway/${authority}`)

  const query = new URLSearchParams({
    Authority: authority,
    Status: choice.data === 'cancel' ? 'NOK' : 'OK',
  })
  return go(`/api/payment/callback?${query}`)
}
