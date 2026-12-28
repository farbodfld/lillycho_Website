import { NextResponse, type NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { orderPath } from '@/lib/order-access'
import { isGateway } from '@/lib/payment'
import { settleGatewayPayment } from '@/lib/payments'

/**
 * Where the gateway sends the buyer back: `?Authority=…&Status=OK|NOK`.
 *
 * Nothing in the query string is trusted. `Status=OK` only means the buyer
 * says they paid; the payment is confirmed by calling verify with the amount
 * *we* stored, so a tampered amount or authority fails at the gateway.
 *
 * Idempotent: reloading this URL after success finds the payment already
 * approved and just shows the order.
 */
export async function GET(request: NextRequest) {
  const authority = request.nextUrl.searchParams.get('Authority') ?? ''
  const home = new URL('/', request.url)
  if (!authority) return NextResponse.redirect(home)

  const payment = await db.payment.findUnique({
    where: { authority },
    include: { order: { select: { orderNumber: true, accessToken: true } } },
  })
  if (!payment || !isGateway(payment.provider)) return NextResponse.redirect(home)

  const show = (result?: 'failed' | 'unverified') =>
    NextResponse.redirect(new URL(orderPath(payment.order, result), request.url))

  if (payment.status === 'APPROVED') return show()

  if (request.nextUrl.searchParams.get('Status') !== 'OK') {
    await db.payment.updateMany({
      where: { id: payment.id, status: 'PENDING', unverifiedSince: null },
      data: { status: 'FAILED' },
    })
    return show('failed')
  }

  // Ask even about one marked failed: "failed" may be an old mistake of ours,
  // and only the gateway knows whether the money is there.
  const result = await settleGatewayPayment(payment)
  if (result === 'paid') return show()
  return show(result === 'refused' ? 'failed' : 'unverified')
}
