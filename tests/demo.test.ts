import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/lib/db'
import { assertAppEnv, isDemo } from '@/lib/app-env'
import { activeDriverName, driverOf } from '@/lib/payment'
import { notifyRestock } from '@/lib/notify'
import { demoNumbers } from '@/lib/sms'
import { placeOrderAction, uploadReceiptAction } from '@/app/actions/checkout'
import { POST as mockBank } from '@/app/api/mock-gateway/route'
import { GET as daily } from '@/app/api/cron/daily/route'
import { exportRoot } from '../scripts/lib/export.mjs'
import { as, visitor } from './context'
import { checkoutForm, cleanUp, formOf, guestWithCart, makeProduct, orderNumberIn, receiptFile } from './fixtures'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})
afterAll(cleanUp)

const choose = (authority: string, choice: string) =>
  as(visitor(), () =>
    mockBank(
      new Request('http://localhost:3101/api/mock-gateway', {
        method: 'POST',
        body: formOf({ authority, choice }),
      }),
    ),
  )

const headersFor = async (appEnv: string) => {
  vi.stubEnv('APP_ENV', appEnv)
  vi.stubEnv('DEMO_PHONE_NUMBERS', '')
  vi.resetModules()
  const { default: config } = await import('../next.config')
  const all = (await config.headers?.())?.find((entry) => entry.source === '/:path*')
  return Object.fromEntries((all?.headers ?? []).map((header) => [header.key, header.value]))
}

describe('demo and production', () => {
  it('never shows sign-in codes on the real site', () => {
    const numbers = { DEMO_PHONE_NUMBERS: '09000000001' }
    expect(() => assertAppEnv({ APP_ENV: 'production', ...numbers })).toThrow(/DEMO_PHONE_NUMBERS/)
    expect(() => assertAppEnv(numbers)).toThrow(/DEMO_PHONE_NUMBERS/)
    expect(() => assertAppEnv({ APP_ENV: 'demo', ...numbers })).not.toThrow()
    expect(demoNumbers({ APP_ENV: 'production', ...numbers })).toEqual([])
    expect(demoNumbers({ APP_ENV: 'demo', DEMO_PHONE_NUMBERS: '+989000000001، ۰۹۰۰۰۰۰۰۰۰۲ nonsense' }))
      .toEqual(['09000000001', '09000000002'])
  })

  it('refuses the mock gateway unless APP_ENV is exactly "demo"', async () => {
    for (const APP_ENV of [undefined, '', 'production', 'Demo', 'test']) {
      expect(() => assertAppEnv({ APP_ENV, PAYMENT_DRIVER: 'mock' })).toThrow(/APP_ENV=demo/)
      expect(isDemo({ APP_ENV })).toBe(false)
    }
    expect(() => assertAppEnv({ APP_ENV: 'demo', PAYMENT_DRIVER: 'mock' })).not.toThrow()

    vi.stubEnv('PAYMENT_DRIVER', 'mock')
    await expect(headersFor('production')).rejects.toThrow(/APP_ENV=demo/)
  })

  it('never opens or confirms a mock payment in production', async () => {
    const authority = `TEST-${randomUUID()}`
    await db.mockBankPayment.create({ data: { authority, amountToman: 1000, paid: true } })
    const bank = driverOf('MOCK')
    expect(await bank.verify({ authority, amountToman: 1000 })).toMatchObject({ status: 'paid' })
    expect(await bank.verify({ authority, amountToman: 999 })).toMatchObject({ status: 'refused' })

    vi.stubEnv('APP_ENV', 'production')
    vi.stubEnv('PAYMENT_DRIVER', 'mock')
    expect(activeDriverName()).toBe('card_to_card')
    expect(await bank.verify({ authority, amountToman: 1000 })).toMatchObject({ status: 'refused' })
    expect((await choose(authority, 'pay')).value?.status).toBe(404)
    await expect(bank.start({ orderNumber: 'x', amountToman: 1, callbackUrl: 'x' })).rejects.toThrow()
    await db.mockBankPayment.delete({ where: { authority } })
  })

  it('keeps only the demo out of search engines', async () => {
    expect((await headersFor('demo'))['X-Robots-Tag']).toContain('noindex')
    const production = await headersFor('')
    expect(production['X-Robots-Tag']).toBeUndefined()
    expect(production['Content-Security-Policy']).toBeTruthy()
  })
})

describe('messages', () => {
  const messagesOf = (orderNumber: string) =>
    db.message.findMany({ where: { order: { orderNumber } }, orderBy: { createdAt: 'asc' } })

  it('are written for the customer and the owner, by order and by receipt', async () => {
    const { variantId } = await makeProduct()
    const who = await guestWithCart(variantId)
    const placed = await as(who, async () => placeOrderAction(null, await checkoutForm()))
    const orderNumber = orderNumberIn(placed.redirect) as string
    const key = new URL(placed.redirect as string, 'http://x').searchParams.get('key') as string
    await as(who, () => uploadReceiptAction(null, formOf({ orderNumber, key, receipt: receiptFile() })))

    const messages = await messagesOf(orderNumber)
    expect(messages.map((m) => m.kind)).toEqual(['order.placed', 'owner.order', 'owner.receipt'])
    expect(messages[0]).toMatchObject({ recipient: expect.stringMatching(/^09/), status: 'NOT_SENT' })
    expect(messages[0].body).toContain(key)
    // The owner's copies must not hand out the customer's secret link.
    expect(messages[1].body + messages[2].body).not.toContain(key)
  })

  it('tell the owner about an online order when it is paid, not before', async () => {
    vi.stubEnv('PAYMENT_DRIVER', 'mock')
    const { variantId } = await makeProduct()
    const who = await guestWithCart(variantId)
    const placed = await as(who, async () => placeOrderAction(null, await checkoutForm()))
    expect(placed.redirect).toContain('/mock-gateway/TEST-')
    const authority = placed.redirect?.split('/').at(-1) as string
    const { order } = await db.payment.findUniqueOrThrow({ where: { authority }, include: { order: true } })
    expect((await messagesOf(order.orderNumber)).map((m) => m.kind)).toEqual(['order.placed'])

    // Paid, browser closed, and the half hour passes.
    await choose(authority, 'close')
    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('PENDING_PAYMENT')
    await choose(authority, 'skip-wait')
    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('PAID')
    expect((await messagesOf(order.orderNumber)).map((m) => m.kind)).toEqual([
      'order.placed', 'order.paid', 'owner.order',
    ])
  })

  it('never undo an order, even when they cannot be written down', async () => {
    const create = vi.spyOn(db.message, 'create').mockRejectedValue(new Error('no table'))
    const { variantId } = await makeProduct()
    const placed = await as(await guestWithCart(variantId), async () =>
      placeOrderAction(null, await checkoutForm()),
    )
    expect(orderNumberIn(placed.redirect)).toBeTruthy()
    expect(create).toHaveBeenCalled()
    create.mockRestore()
  })

  it('leave people on the restock list until something really reached them', async () => {
    const { variantId } = await makeProduct()
    const contact = `0912${String(Date.now()).slice(-7)}`
    await db.stockAlert.create({ data: { variantId, contact } })
    await notifyRestock(variantId)
    expect(await db.message.count({ where: { recipient: contact, kind: 'restock' } })).toBe(1)
    expect((await db.stockAlert.findFirstOrThrow({ where: { variantId } })).notifiedAt).toBeNull()
    await db.message.deleteMany({ where: { recipient: contact } })
  })
})

describe('the daily job', () => {
  it('needs the secret, and removes only guest carts nobody can open', async () => {
    vi.stubEnv('CRON_SECRET', 'right')
    const call = (secret: string) =>
      as(visitor(), async () =>
        daily(new Request('http://x/api/cron/daily', { headers: { authorization: `Bearer ${secret}` } })),
      )
    const { variantId } = await makeProduct()
    const old = new Date(Date.now() - 61 * 24 * 60 * 60 * 1000)
    const cart = (itemAge: Date) =>
      db.cart.create({
        data: {
          token: randomUUID(),
          updatedAt: old,
          items: { create: { variantId, quantity: 1, createdAt: itemAge } },
        },
      })
    const [forgotten, inUse] = [await cart(old), await cart(new Date())]

    expect((await call('wrong')).value?.status).toBe(401)
    expect(await db.cart.count({ where: { id: forgotten.id } })).toBe(1)

    expect(await (await call('right')).value?.json()).toMatchObject({ ok: true })
    expect(await db.cart.count({ where: { id: forgotten.id } })).toBe(0)
    expect(await db.cart.count({ where: { id: inUse.id } })).toBe(1)
  })
})

describe('database exports', () => {
  it('go outside the project and OneDrive', () => {
    vi.stubEnv('DB_EXPORT_DIR', '')
    expect(exportRoot()).toBe(join(homedir(), 'lillycho-backups', 'db-exports'))
    vi.stubEnv('DB_EXPORT_DIR', join(process.cwd(), '.db-exports'))
    expect(() => exportRoot()).toThrow(/Refusing/)
    vi.stubEnv('OneDrive', join(homedir(), 'SomeDrive'))
    vi.stubEnv('DB_EXPORT_DIR', join(homedir(), 'SomeDrive', 'exports'))
    expect(() => exportRoot()).toThrow(/Refusing/)
  })
})
