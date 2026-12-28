import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

/**
 * Keeps the Supabase project awake.
 *
 * A free Supabase project pauses after seven days without database activity and
 * does not come back until somebody restores it by hand from the dashboard —
 * which would mean the demo is dead every time the brand opens it. One query a
 * day, scheduled in vercel.json, is enough to stop that ever happening.
 *
 * Vercel's Hobby plan allows one cron run per day, which is all this needs.
 */
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  // Vercel sends `Authorization: Bearer $CRON_SECRET` on scheduled runs. In
  // production a missing secret closes the route rather than opening it.
  const secret = process.env.CRON_SECRET
  const open = !secret && process.env.NODE_ENV !== 'production'
  if (!open && request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false }, { status: 401 })
  }

  const products = await db.product.count()
  return NextResponse.json({ ok: true, products, at: new Date().toISOString() })
}
