import { NextResponse } from 'next/server'

/**
 * Order intake stub.
 *
 * There is no commerce backend and no payment gateway: orders are finalised in
 * a DM, which is how the brand already works. This route exists so the client
 * has somewhere to post a completed order, and so wiring in a real store later
 * is a change in one place.
 *
 * It logs the payload on the server and returns a reference the customer can
 * quote. Nothing is persisted.
 */

interface OrderPayload {
  kind: 'cart' | 'custom'
  summary: string
  contact?: { name?: string; phone?: string; instagram?: string }
}

function isOrderPayload(value: unknown): value is OrderPayload {
  if (typeof value !== 'object' || value === null) return false
  const payload = value as Partial<OrderPayload>
  return (
    (payload.kind === 'cart' || payload.kind === 'custom') &&
    typeof payload.summary === 'string' &&
    payload.summary.length > 0 &&
    payload.summary.length < 8000
  )
}

export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, error: 'پیام سفارش خوانده نشد.' }, { status: 400 })
  }

  if (!isOrderPayload(body)) {
    return NextResponse.json({ ok: false, error: 'اطلاعات سفارش کامل نیست.' }, { status: 400 })
  }

  // Server-side only; the customer's copy of the order is the message they send.
  console.info('[lillycho] order received', {
    kind: body.kind,
    at: new Date().toISOString(),
    length: body.summary.length,
  })

  const reference = `LC-${Date.now().toString(36).toUpperCase()}`
  return NextResponse.json({ ok: true, reference })
}
