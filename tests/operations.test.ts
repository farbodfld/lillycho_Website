import { randomBytes } from 'node:crypto'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { addToCartAction } from '@/app/actions/cart'
import { POST as count } from '@/app/api/count/route'
import { GET as health } from '@/app/api/health/route'
import { forgetOldRows } from '@/lib/cleanup'
import { tehranDay } from '@/lib/counts'
import { db } from '@/lib/db'
import { guarded } from '@/lib/guarded'
import { logError, withoutDetails } from '@/lib/log'
import { oldCategory, oldProduct } from '@/lib/old-addresses'
import { as, visitor } from './context'
import { cleanUp, makeProduct, makeUser } from './fixtures'

const RUN = `t_${randomBytes(4).toString('hex')}`

afterAll(async () => {
  await db.errorLog.deleteMany({ where: { place: { contains: RUN } } })
  await db.dailyCount.deleteMany({ where: { slug: { startsWith: 't_' } } })
  await cleanUp()
  await db.$disconnect()
})

const quietly = async <T>(task: () => Promise<T>) => {
  const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const value = await task()
    return { value, printed: spy.mock.calls.flat().join('\n') }
  } finally {
    spy.mockRestore()
  }
}

describe('the error log', () => {
  const PRIVATE = ['09121234567', '۰۹۱۲۱۲۳۴۵۶۷', '0912 123 4567', 'zahra@example.com', 'خیابان ولیعصر', '6037991234567890', 'aB3dE5fG7hI9jK1lM3nO5pQ7']

  it('keeps nothing that could be about a customer', () => {
    const text = withoutDetails(
      `Unique constraint failed for ${PRIVATE[0]} ${PRIVATE[1]} (${PRIVATE[2]}) ${PRIVATE[3]} at "${PRIVATE[4]}" card ${PRIVATE[5]} token ${PRIVATE[6]} https://x.test/order/LC-ABC?key=1`,
    )
    for (const secret of [...PRIVATE, 'LC-ABC']) expect(text).not.toContain(secret)
    expect(text).toContain('Unique constraint failed')
  })

  it('leaves out the query Prisma quotes', () => {
    const text = withoutDetails('Invalid `db.order.create()` invocation:\n{\n  data: {\n    customerName: زهرا رضایی\n  }\n}\nArgument `phone` is missing.')
    expect(text).toBe('Invalid `db.order.create()` invocation: … Argument `phone` is missing.')
  })

  it('counts the same error instead of repeating it', async () => {
    const { printed } = await quietly(async () => {
      for (const phone of ['09121234567', '09357654321']) await logError(RUN, new TypeError(`no answer for ${phone}`))
    })
    const rows = await db.errorLog.findMany({ where: { place: RUN } })
    expect(rows).toEqual([expect.objectContaining({ count: 2, message: 'TypeError: no answer for [number]' })])
    expect(printed.split('\n').map((line) => JSON.parse(line).place)).toEqual([RUN, RUN])
    expect(printed).not.toMatch(/0912|0935/)
  })

  it('gets what an action throws, while the visitor gets a sentence', async () => {
    const { value } = await quietly(() => guarded(RUN, async () => { throw new Error('boom') }))
    expect(value).toMatchObject({ ok: false, message: expect.stringMatching(/[آ-ی]/) })
    expect(await db.errorLog.count({ where: { place: `action ${RUN}` } })).toBe(1)
  })

  it('is emptied after 90 days', async () => {
    const at = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000)
    for (const days of [89, 91]) {
      await db.errorLog.create({ data: { fingerprint: `${RUN}-${days}`, place: `${RUN} old`, message: 'x', lastAt: at(days) } })
    }
    await forgetOldRows()
    expect((await db.errorLog.findMany({ where: { place: `${RUN} old` } })).map((row) => row.fingerprint)).toEqual([`${RUN}-89`])
  })
})

describe('the counts', () => {
  const tell = (body: unknown, who = visitor(), agent = 'Mozilla/5.0') =>
    as(who, () => count(new Request('http://x/api/count', { method: 'POST', body: JSON.stringify(body), headers: { 'user-agent': agent } })))
  const counted = async (event: string, slug: string) =>
    (await db.dailyCount.findUnique({ where: { day_event_slug: { day: tehranDay(), event, slug } } }))?.count ?? 0

  it('count looks at a product, but not by staff or robots', async () => {
    const { slug } = await makeProduct()
    const look = { event: 'product.view', slug }
    await tell(look)
    await tell(look)
    expect(await counted('product.view', slug)).toBe(2)
    await tell(look, (await makeUser('admin')).visitor)
    await tell(look, (await makeUser('owner')).visitor)
    await tell(look, visitor(), 'Googlebot/2.1')
    expect(await counted('product.view', slug)).toBe(2)
  })

  it('take no names from outside and always answer the same', async () => {
    const made = `t_made_up_${RUN}`
    for (const body of [{ event: 'product.view', slug: made }, { event: made }, { event: 'cart.add', slug: made }, null]) {
      expect((await tell(body)).value!.status).toBe(204)
    }
    expect(await db.dailyCount.count({ where: { OR: [{ slug: made }, { event: made }] } })).toBe(0)
  })

  it('count what goes into a cart, and not what is refused', async () => {
    const { slug, variantId } = await makeProduct({ stock: 1 })
    const who = visitor()
    await as(who, () => addToCartAction({ variantId, quantity: 1 }))
    expect(await counted('cart.add', slug)).toBe(1)
    await as(visitor(), () => addToCartAction({ variantId: 'nothing', quantity: 1 }))
    expect(await counted('cart.add', slug)).toBe(1)
  })

  it('use the day in Tehran', () => {
    expect(tehranDay(new Date('2026-12-29T20:29:00Z')).toISOString()).toBe('2026-12-29T00:00:00.000Z')
    expect(tehranDay(new Date('2026-12-29T20:31:00Z')).toISOString()).toBe('2026-12-30T00:00:00.000Z')
  })
})

describe('the health address', () => {
  it('says so when the database cannot be reached', async () => {
    expect((await health()).status).toBe(200)
    const spy = vi.spyOn(db, '$queryRaw').mockRejectedValue(new Error('down') as never)
    const answer = await health()
    spy.mockRestore()
    expect(answer.status).toBe(503)
    expect(await answer.json()).toEqual({ ok: false })
  })
})

describe('addresses of the previous site', () => {
  it('lead to the same product, or to the list while it is not on sale', async () => {
    const { slug, productId } = await makeProduct()
    const old = `محصول-قدیمی-${slug}`
    await db.product.update({ where: { id: productId }, data: { sourceSlug: old } })
    expect(await oldProduct(encodeURIComponent(old))).toEqual({ path: `/product/${slug}`, permanent: true })
    expect(await oldProduct(old)).toEqual({ path: `/product/${slug}`, permanent: true })
    await db.product.update({ where: { id: productId }, data: { isActive: false } })
    expect(await oldProduct(old)).toEqual({ path: '/products', permanent: false })
    expect(await oldProduct('no-such-thing')).toBeNull()
    expect(await oldProduct('%E0%A4%A')).toBeNull()
  })

  it('find a category by its name', async () => {
    expect(await oldCategory('کریستال-ها')).toEqual({ path: '/category/crystals', permanent: true })
    expect(await oldCategory('دوره-های-آنلاین')).toEqual({ path: '/course', permanent: true })
    expect(await oldCategory('انرژی-بار')).toEqual({ path: '/products', permanent: false })
  })
})
