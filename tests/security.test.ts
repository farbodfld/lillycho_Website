import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/lib/db'
import { mayOpenOrder } from '@/lib/order-access'
import { releaseExpiredOrders } from '@/lib/expiry'
import { sanitizeDescription } from '@/lib/sanitize-html'
import { sniff } from '@/lib/storage'
import { readOrderStatus } from '@/lib/shop/orders'
import { searchProducts, readProduct } from '@/lib/shop/products'
import { placeOrderAction, quoteAction, retryPaymentAction, uploadReceiptAction } from '@/app/actions/checkout'
import { createStockAlertAction, submitCustomOrderAction } from '@/app/actions/requests'
import { reviewPaymentAction, setOrderStatusAction } from '@/app/actions/admin-orders'
import { updateProductAction, updateVariantAction } from '@/app/actions/admin-products'
import { GET as receiptRoute } from '@/app/api/receipts/[paymentId]/route'
import { as, visitor, type Visitor } from './context'
import {
  ageOrder, checkoutForm, cleanUp, formOf, guestWithCart, makeProduct, makeUser, orderNumberIn,
  receiptFile, stockOf, testPhone,
} from './fixtures'

afterAll(cleanUp)
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

async function order(options: { stock?: number } = {}) {
  const product = await makeProduct(options)
  const who = await guestWithCart(product.variantId)
  const form = await checkoutForm()
  const { redirect } = await as(who, () => placeOrderAction(null, form))
  const orderNumber = orderNumberIn(redirect) as string
  const key = new URL(redirect as string, 'http://x').searchParams.get('key') as string
  return { ...product, who, orderNumber, key }
}
const upload = (who: Visitor, orderNumber: string, key: string, receipt = receiptFile()) =>
  as(who, () => uploadReceiptAction(null, formOf({ orderNumber, key, receipt })))
const openReceipt = (who: Visitor, paymentId: string) =>
  as(who, () => receiptRoute(new Request('http://x'), { params: Promise.resolve({ paymentId }) }))
const paymentsOf = (orderNumber: string) => db.payment.findMany({ where: { order: { orderNumber } } })
const read = (orderNumber: string) => db.order.findUniqueOrThrow({ where: { orderNumber } })

describe('receipts', () => {
  it('need the secret link, and only staff can read them', async () => {
    const { who, orderNumber, key } = await order()

    expect((await upload(visitor(), orderNumber, '')).value).toMatchObject({ ok: false })
    expect((await upload(visitor(), orderNumber, `${key}x`)).value).toMatchObject({ ok: false })
    expect((await read(orderNumber)).status).toBe('PENDING_PAYMENT')

    expect((await upload(who, orderNumber, key)).redirect).toContain(orderNumber)
    const [payment] = await paymentsOf(orderNumber)
    expect(payment.receiptUrl).toMatch(/^receipts\/[0-9a-f-]+\.png$/)

    const customer = await makeUser()
    expect((await openReceipt(visitor(), payment.id)).value?.status).toBe(404)
    expect((await openReceipt(customer.visitor, payment.id)).value?.status).toBe(404)
    const staff = await makeUser('admin')
    const served = (await openReceipt(staff.visitor, payment.id)).value
    expect(served?.status).toBe(200)
    expect(served?.headers.get('content-type')).toBe('image/png')
    expect(served?.headers.get('cache-control')).toContain('no-store')
  })

  it('are judged by their content, not by what the browser says', async () => {
    const { who, orderNumber, key } = await order()
    const fake = new File(['<html><script>alert(1)</script>'], 'a.png', { type: 'image/png' })
    expect((await upload(who, orderNumber, key, fake)).value).toMatchObject({ ok: false })
    expect(sniff(Buffer.from('%PDF-1.7'))).toBe('pdf')
    expect(sniff(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpg')
    expect(sniff(Buffer.from('GIF89a'))).toBeNull()
  })

  it('are kept and flagged when they arrive after the order ran out of time', async () => {
    const { who, orderNumber, key, variantId } = await order({ stock: 1 })
    await ageOrder(orderNumber, 25)
    await as(visitor(), () => releaseExpiredOrders({ variantIds: [variantId] }))
    await upload(who, orderNumber, key)
    const after = await read(orderNumber)
    expect(after.status).toBe('CANCELLED')
    expect(after.attentionNote).toBeTruthy()
    expect((await paymentsOf(orderNumber))[0]).toMatchObject({ status: 'AWAITING_REVIEW' })
  })
})

describe('order links', () => {
  it('open with the key or the owner, never with the number alone', async () => {
    const guest = { userId: null, accessToken: 'secret-token' }
    expect(mayOpenOrder(guest, {})).toBe(false)
    expect(mayOpenOrder(guest, { userId: null, key: '' })).toBe(false)
    expect(mayOpenOrder(guest, { key: 'secret-token' })).toBe(true)
    expect(mayOpenOrder({ ...guest, userId: 'a' }, { userId: 'b' })).toBe(false)
    expect(mayOpenOrder({ ...guest, userId: 'a' }, { userId: 'a' })).toBe(true)

    const { orderNumber, key } = await order()
    const stranger = { userId: null, cartToken: null, ip: 'x' }
    const missing = await readOrderStatus(stranger, { orderNumber: 'LC-ZZZZZZ' })
    expect(await readOrderStatus(stranger, { orderNumber })).toEqual(missing)
    expect(await readOrderStatus(stranger, { orderNumber, key })).toMatchObject({
      ok: true,
      data: { orderNumber, status: 'PENDING_PAYMENT' },
    })
  })
})

describe('releasing expired orders', () => {
  it('gives stock back once, however many sweeps run together', async () => {
    const { orderNumber, variantId } = await order({ stock: 1 })
    await ageOrder(orderNumber, 25)
    await Promise.all(
      Array.from({ length: 5 }, () =>
        as(visitor(), () => releaseExpiredOrders({ variantIds: [variantId] })),
      ),
    )
    expect(await stockOf(variantId)).toBe(1)
  })
})

describe('paying again', () => {
  it('opens the gateway for the same order without a second payment row', async () => {
    vi.stubEnv('PAYMENT_DRIVER', 'zarinpal')
    vi.stubEnv('ZARINPAL_MERCHANT_ID', 'test-merchant')
    let up = false
    vi.stubGlobal('fetch', async () => {
      if (!up) throw new Error('down')
      return Response.json({ data: { code: 100, authority: `A${testPhone()}` }, errors: [] })
    })
    const { who, orderNumber, key } = await order()
    const retry = (secret: string) =>
      as(who, () => retryPaymentAction(null, formOf({ orderNumber, key: secret })))

    expect((await retry(key)).value).toMatchObject({ ok: false })
    up = true
    expect((await retry('wrong')).value).toMatchObject({ ok: false })
    expect((await retry(key)).redirect).toContain('zarinpal.com/pg/StartPay/')
    expect(await paymentsOf(orderNumber)).toHaveLength(1)
  })
})

describe('rate limits', () => {
  it('stop repeated custom orders and stock alerts from one phone', async () => {
    const who = visitor()
    const phone = testPhone()
    const results = []
    for (let i = 0; i < 6; i++) {
      results.push((await as(who, () => submitCustomOrderAction({ name: 'تست', phone }))).value)
    }
    await db.customOrderRequest.deleteMany({ where: { phone } })
    expect(results.map((r) => r?.ok)).toEqual([true, true, true, true, true, false])

    const { variantId } = await makeProduct({ stock: 0 })
    expect((await as(who, () => createStockAlertAction({ variantId, contact: 'nonsense' }))).value).toMatchObject({ ok: false })
    expect((await as(who, () => createStockAlertAction({ variantId, contact: phone }))).value).toMatchObject({ ok: true })
  })

  it('stop guessing coupon codes', async () => {
    const { variantId } = await makeProduct()
    const who = await guestWithCart(variantId)
    const guess = async () => (await as(who, () => quoteAction({ couponCode: 'NOPE' }))).value
    for (let i = 0; i < 15; i++) expect(await guess()).toMatchObject({ ok: true })
    expect(await guess()).toMatchObject({ ok: false })
    // Without a code the totals still work.
    expect((await as(who, () => quoteAction({}))).value).toMatchObject({ ok: true })
  })
})

describe('the admin panel', () => {
  it('sanitises descriptions, and records who changed what', async () => {
    const { productId, variantId, slug } = await makeProduct()
    const admin = await makeUser('admin')
    await as(admin.visitor, () =>
      updateProductAction({}, formOf({
        productId, nameFa: 'تست', pieceCount: '', accent: 'grape', isActive: 'on',
        descriptionHtml: '<p onclick="x()">سلام <img src=x onerror=alert(1)><script>alert(1)</script></p>',
      })),
    )
    expect((await db.product.findUniqueOrThrow({ where: { id: productId } })).descriptionHtml).toBe('<p>سلام </p>')

    await as(admin.visitor, () =>
      updateVariantAction({}, formOf({ variantId, priceToman: '۱۲۰٬۰۰۰', stock: '۳', stockBefore: '5', isActive: 'on' })),
    )
    const log = await db.auditLog.findFirstOrThrow({ where: { entityId: variantId } })
    expect(log).toMatchObject({
      actorId: admin.id,
      action: 'variant.update',
      detail: { product: slug, from: { priceToman: 100000 }, to: { priceToman: 120000, stock: 3 } },
    })
    // An empty field is refused; it used to be saved as zero.
    const empty = await as(admin.visitor, () =>
      updateVariantAction({}, formOf({ variantId, priceToman: '', stock: '3', stockBefore: '3', isActive: 'on' })),
    )
    expect(empty.value?.error).toBeTruthy()
    await db.auditLog.deleteMany({ where: { actorId: admin.id } })
  })

  it('refuses customers', async () => {
    const { orderNumber } = await order()
    const { id } = await read(orderNumber)
    const [payment] = await paymentsOf(orderNumber)
    const { visitor: customer } = await makeUser()
    for (const task of [
      () => setOrderStatusAction({}, formOf({ orderId: id, status: 'PAID' })),
      () => reviewPaymentAction({}, formOf({ paymentId: payment.id, decision: 'approve' })),
    ]) {
      expect((await as(customer, task)).redirect).toBe('/admin/login')
    }
    expect((await read(orderNumber)).status).toBe('PENDING_PAYMENT')
  })
})

describe('sanitizeDescription', () => {
  it.each([
    ['<<script>script>alert(1)<</script>/script>', /<(?!\/?(p|strong|em|br|ul|ol|li)\b)/],
    ['<svg/onload=alert(1)>', /svg/],
    ['<p style="x">a</p><iframe src=//x></iframe>', /style|iframe/],
    ['<a href="javascript:alert(1)">a</a>', /href|javascript/],
  ])('leaves nothing live in %s', (html, forbidden) => {
    expect(sanitizeDescription(html)).not.toMatch(forbidden)
  })
})

describe('the database', () => {
  it('has row level security, without policies, on every table', async () => {
    const open = await db.$queryRawUnsafe<{ relname: string }[]>(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'test' and c.relkind in ('r', 'p') and not c.relrowsecurity`,
    )
    expect(open).toEqual([])
    const policies = await db.$queryRawUnsafe<unknown[]>(
      `select 1 from pg_policies where schemaname = 'test'`,
    )
    expect(policies).toEqual([])
  })

  it('refuses impossible numbers by itself', async () => {
    const { variantId } = await makeProduct()
    const set = (data: object) => db.productVariant.update({ where: { id: variantId }, data })
    await expect(set({ stock: -1 })).rejects.toThrow()
    await expect(set({ priceToman: -1 })).rejects.toThrow()
  })
})

describe('shop functions', () => {
  it('say when a fact is unknown instead of guessing', async () => {
    const { slug, productId } = await makeProduct()
    expect(await readProduct(slug)).toMatchObject({
      ok: true,
      data: { slug, facts: { allergensFa: null, weightGrams: null, occasionsFa: [] } },
    })
    await db.product.update({ where: { id: productId }, data: { occasionsFa: ['تولد'] } })
    const found = await searchProducts({ text: slug, occasionFa: 'تولد', inStockOnly: true })
    expect(found.ok && found.data.map((p) => p.slug)).toEqual([slug])
    expect(await searchProducts({ text: slug, maxPriceToman: 10 })).toEqual({ ok: true, data: [] })
  })
})
