import { NextResponse, type NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { zarinpalDriver } from '@/lib/payment/zarinpal'
import { notifyOrderStatus } from '@/lib/notify'

/**
 * Where ZarinPal sends the buyer back: `?Authority=…&Status=OK|NOK`.
 *
 * Nothing in the query string is trusted. `Status=OK` only means the buyer
 * says they paid; the payment is confirmed by calling verify with the amount
 * *we* stored, so a tampered amount or authority fails at the gateway.
 *
 * Idempotent: reloading this URL after success finds the payment already
 * approved and just shows the order. The approval itself is a conditional
 * update on `status = PENDING`, so two concurrent callbacks cannot both mark
 * the order paid.
 */
export async function GET(request: NextRequest) {
  const authority = request.nextUrl.searchParams.get('Authority') ?? ''
  const status = request.nextUrl.searchParams.get('Status')
  const home = new URL('/', request.url)

  if (!authority) return NextResponse.redirect(home)

  const payment = await db.payment.findUnique({
    where: { authority },
    include: { order: { select: { id: true, orderNumber: true } } },
  })
  if (!payment || payment.provider !== 'ZARINPAL') return NextResponse.redirect(home)

  const orderUrl = (result?: 'failed') =>
    new URL(`/order/${payment.order.orderNumber}${result ? `?payment=${result}` : ''}`, request.url)

  if (payment.status === 'APPROVED') return NextResponse.redirect(orderUrl())
  if (payment.status !== 'PENDING') return NextResponse.redirect(orderUrl('failed'))

  if (status !== 'OK') {
    await db.payment.updateMany({
      where: { id: payment.id, status: 'PENDING' },
      data: { status: 'FAILED' },
    })
    return NextResponse.redirect(orderUrl('failed'))
  }

  // Verify with ZarinPal even if the active driver has since been switched,
  // because this payment was started there.
  const verified = await zarinpalDriver.verify({ authority, amountToman: payment.amountToman })

  if (!verified.ok) {
    await db.payment.updateMany({
      where: { id: payment.id, status: 'PENDING' },
      data: { status: 'FAILED', rejectionReason: verified.message ?? null },
    })
    return NextResponse.redirect(orderUrl('failed'))
  }

  const approved = await db.$transaction(async (tx) => {
    const { count } = await tx.payment.updateMany({
      where: { id: payment.id, status: 'PENDING' },
      data: {
        status: 'APPROVED',
        refId: verified.refId ?? null,
        cardPan: verified.cardPan ?? null,
      },
    })
    if (count === 0) return false
    await tx.order.updateMany({
      where: { id: payment.order.id, status: { in: ['PENDING_PAYMENT', 'PAYMENT_REVIEW'] } },
      data: { status: 'PAID', paidAt: new Date() },
    })
    return true
  })

  if (approved) await notifyOrderStatus(payment.order.id)
  return NextResponse.redirect(orderUrl())
}
