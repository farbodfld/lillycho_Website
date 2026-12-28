import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { releaseExpiredOrders } from '@/lib/expiry'
import { settleOpenPayments } from '@/lib/payments'
import { forgetOldRows } from '@/lib/cleanup'

/**
 * The once-a-day job, scheduled in vercel.json. Vercel's Hobby plan allows one
 * run a day, so nothing depends on it: it only tidies up what no visitor or
 * admin happened to trigger.
 *
 * Running at all also keeps the Supabase project awake: a free one pauses after
 * seven days without database activity.
 */
export const dynamic = 'force-dynamic'

function allowed(request: Request) {
  // Vercel sends `Authorization: Bearer $CRON_SECRET` on scheduled runs. In
  // production a missing secret closes the route rather than opening it.
  const secret = process.env.CRON_SECRET
  if (!secret) return process.env.NODE_ENV !== 'production'
  const given = Buffer.from(request.headers.get('authorization') ?? '')
  const expected = Buffer.from(`Bearer ${secret}`)
  return given.length === expected.length && timingSafeEqual(given, expected)
}

export async function GET(request: Request) {
  if (!allowed(request)) return NextResponse.json({ ok: false }, { status: 401 })

  // First the payments a gateway once failed to answer about, on orders that
  // may be closed by now. The expiry sweep asks about its own.
  const asked = await settleOpenPayments()
  const released = await releaseExpiredOrders({ take: 100 })
  const removed = await forgetOldRows()
  return NextResponse.json({ ok: true, asked, released, removed, at: new Date().toISOString() })
}
