import { db } from '@/lib/db'

/** For a monitor: whether the shop answers and can reach its database. */
export const dynamic = 'force-dynamic'

const TIMEOUT = 5000

export async function GET() {
  const database = await Promise.race([
    db.$queryRaw`select 1`.then(() => true, () => false),
    new Promise<false>((resolve) => setTimeout(resolve, TIMEOUT, false)),
  ])
  return Response.json({ ok: database }, { status: database ? 200 : 503, headers: { 'Cache-Control': 'no-store' } })
}
