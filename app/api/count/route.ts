import { z } from 'zod'
import { getSession } from '@/lib/auth/dal'
import { currentShopper } from '@/lib/cart'
import { ON_SALE } from '@/lib/catalog'
import { countEvent } from '@/lib/counts'
import { db } from '@/lib/db'
import { guarded } from '@/lib/guarded'
import { allow } from '@/lib/rate-limit'

const Input = z.discriminatedUnion('event', [
  z.object({ event: z.literal('product.view'), slug: z.string().min(1).max(200) }),
  z.object({ event: z.literal('checkout.start') }),
])
const ROBOT = /bot|crawl|spider|preview|lighthouse/i

/**
 * Told by the page itself, because product pages are prerendered. Says nothing
 * back, and keeps nothing about who was there.
 */
export async function POST(request: Request) {
  await guarded('count', async () => {
    const parsed = Input.safeParse(await request.json().catch(() => null))
    if (!parsed.success || ROBOT.test(request.headers.get('user-agent') ?? '')) return
    const role = (await getSession())?.user.role
    if (role === 'owner' || role === 'admin') return
    if (!(await allow({ 'count.ip': (await currentShopper()).ip }))) return
    if (parsed.data.event === 'checkout.start') return countEvent('checkout.start')
    const { slug } = parsed.data
    if (await db.product.count({ where: { slug, ...ON_SALE } })) await countEvent('product.view', slug)
  })
  return new Response(null, { status: 204 })
}
