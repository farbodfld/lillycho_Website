/**
 * The shop, end to end, against a running server and the real database.
 *
 *   npm run build && npm run start      # in one terminal
 *   node scripts/flows-commerce.mjs     # in another
 *
 * Walks: add to cart → reload (server cart survives) → checkout with a coupon
 * and a *tampered* hidden price field → upload a receipt → admin approves →
 * order PAID, stock and coupon counted, customer sees it in /account. Then:
 * cancelling restores stock, two buyers racing for the last box produce exactly
 * one order, and a customer cannot open /admin.
 *
 * Google sign-in cannot be scripted, so two throwaway users (one staff) get a
 * session written straight into the database, signed exactly the way Better
 * Auth signs its cookie. Everything the run creates is deleted at the end and
 * the borrowed variant's stock is restored, even when a check fails.
 */
import 'dotenv/config'
import { randomBytes, createHmac } from 'node:crypto'
import pg from 'pg'
import { createClient } from '@supabase/supabase-js'
import { chromium } from 'playwright'

const BASE = process.env.BASE_URL ?? 'http://localhost:3000'
const SECRET = process.env.BETTER_AUTH_SECRET
if (!SECRET) throw new Error('BETTER_AUTH_SECRET is required.')

const db = new pg.Client({ connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL })
await db.connect()
const q = async (sql, params = []) => (await db.query(sql, params)).rows

const failures = []
const check = (label, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `  — ${detail}` : ''}`)
  if (!ok) failures.push(label)
}

const STARTED = new Date().toISOString()
const RUN = randomBytes(3).toString('hex')
const PHONE = '09120000000'
const COUPON = `E2E${RUN.toUpperCase()}`
const id = () => `e2e_${randomBytes(10).toString('hex')}`

/** Better Auth's cookie: `token.base64(hmac-sha256)`, URI-encoded. */
const signed = (token) =>
  encodeURIComponent(`${token}.${createHmac('sha256', SECRET).update(token).digest('base64')}`)

async function makeUser(role) {
  const userId = id()
  const token = randomBytes(24).toString('hex')
  await q(
    `insert into "user" (id, name, email, "emailVerified", role, "createdAt", "updatedAt")
     values ($1, $2, $3, true, $4, now(), now())`,
    [userId, `تست ${role}`, `e2e-${role}-${RUN}@lillycho.test`, role],
  )
  await q(
    `insert into session (id, token, "userId", "expiresAt", "createdAt", "updatedAt")
     values ($1, $2, $3, now() + interval '1 hour', now(), now())`,
    [id(), token, userId],
  )
  return { userId, cookie: signed(token) }
}

// A real, in-stock, single-variant physical product to borrow for the run.
const [target] = await q(`
  select v.id, v.stock, v."priceToman", p.slug, p."nameFa"
  from product_variant v join product p on p.id = v."productId"
  where p."isActive" and v."isActive" and not p."isDigital"
    and (select count(*) from product_variant w where w."productId" = p.id) = 1
  order by p."sortOrder" limit 1`)
if (!target) throw new Error('No single-variant product to test with.')
console.log(`using ${target.slug} (${target.priceToman} تومان, stock ${target.stock})\n`)

const setStock = (n) => q(`update product_variant set stock = $1 where id = $2`, [n, target.id])
const stockNow = async () => (await q(`select stock from product_variant where id = $1`, [target.id]))[0].stock

const customer = await makeUser('user')
const admin = await makeUser('admin')
await q(
  `insert into coupon (id, code, type, value, "maxUses", "usedCount", "isActive", "createdAt", "updatedAt")
   values ($1, $2, 'PERCENT', 10, 1, 0, true, now(), now())`,
  [id(), COUPON],
)
await setStock(5)

const browser = await chromium.launch()
const contextFor = async (cookie) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fa-IR' })
  if (cookie) {
    await context.addCookies([
      { name: 'better-auth.session_token', value: cookie, url: BASE, httpOnly: true, sameSite: 'Lax' },
    ])
  }
  return context
}

// 1×1 PNG, a valid image for the upload check.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

async function fillCheckout(page, { coupon } = {}) {
  await page.getByLabel('نام و نام خانوادگی').fill('تست خودکار')
  await page.getByLabel('شماره تماس').fill('۰۹۱۲۰۰۰۰۰۰۰')
  await page.getByLabel('استان').fill('تهران')
  await page.getByLabel('شهر').fill('تهران')
  await page.getByLabel('نشانی').fill('خیابان تست، پلاک ۱')
  if (coupon) {
    await page.getByLabel('کد تخفیف').fill(coupon)
    await page.getByRole('button', { name: 'اعمال' }).click()
    await page.waitForTimeout(1500)
  }
}

async function addToCart(page) {
  await page.goto(`${BASE}/product/${target.slug}`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'افزودن به سبد خرید' }).click()
  await page.getByRole('dialog', { name: 'سبد خرید' }).waitFor({ timeout: 10_000 })
}

let orderNumber = null

try {
  // --- Customer: cart → checkout ------------------------------------------

  const shopper = await contextFor(customer.cookie)
  const page = await shopper.newPage()

  await addToCart(page)
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  const badge = await page.getByRole('button', { name: /سبد خرید/ }).first().getAttribute('aria-label')
  check('server cart survives a reload', /۱/.test(badge ?? ''), badge ?? '(no label)')

  await page.goto(`${BASE}/checkout`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'ثبت سفارش' }).click()
  await page.waitForTimeout(800)
  check('checkout refuses an empty form', (await page.getByRole('alert').count()) >= 1)

  await fillCheckout(page, { coupon: COUPON })
  const pageText = await page.textContent('body')
  check('coupon is applied server-side', (pageText ?? '').includes('کد تخفیف اعمال شد'))

  // Tampering: smuggle price fields into the form. The server must ignore them.
  await page.evaluate(() => {
    const form = document.querySelector('input[name="customerName"]').closest('form')
    for (const [name, value] of [['totalToman', '1'], ['unitPriceToman', '1'], ['priceToman', '1']]) {
      const input = document.createElement('input')
      input.type = 'hidden'
      input.name = name
      input.value = value
      form.append(input)
    }
  })

  await page.getByRole('button', { name: 'ثبت سفارش' }).click()
  await page.waitForURL(/\/order\/LC-/, { timeout: 20_000 })
  orderNumber = page.url().split('/order/')[1].split('?')[0]
  check('order placed and confirmation shown', Boolean(orderNumber), orderNumber)

  const [order] = await q(`select * from "order" where "orderNumber" = $1`, [orderNumber])
  const expectedDiscount = Math.floor(target.priceToman / 10)
  check(
    'tampered price ignored — total re-priced from the database',
    order.subtotalToman === target.priceToman &&
      order.discountToman === expectedDiscount &&
      order.totalToman === target.priceToman - expectedDiscount + order.shippingToman,
    `subtotal ${order.subtotalToman}, discount ${order.discountToman}, total ${order.totalToman}`,
  )
  check('order is tied to the account', order.userId === customer.userId)
  check('stock decremented at checkout', (await stockNow()) === 4)
  const [coupon] = await q(`select "usedCount" from coupon where code = $1`, [COUPON])
  check('coupon use counted', coupon.usedCount === 1)
  const [address] = await q(`select count(*)::int as n from address where "userId" = $1`, [customer.userId])
  check('address remembered for next time', address.n === 1)

  // --- Customer: receipt --------------------------------------------------

  await page.setInputFiles('#receipt', { name: 'receipt.png', mimeType: 'image/png', buffer: PNG })
  await page.getByRole('button', { name: 'ارسال رسید' }).click()
  await page.waitForTimeout(3000)
  const [afterUpload] = await q(
    `select o.status, p.status as "paymentStatus", p."receiptUrl"
     from "order" o join payment p on p."orderId" = o.id where o."orderNumber" = $1`,
    [orderNumber],
  )
  check('receipt upload moves order to review', afterUpload.status === 'PAYMENT_REVIEW', afterUpload.status)
  check('receipt stored', Boolean(afterUpload.receiptUrl), afterUpload.receiptUrl ?? '')

  // --- Admin: approve -----------------------------------------------------

  const adminContext = await contextFor(admin.cookie)
  const adminPage = await adminContext.newPage()

  for (const path of ['/admin', '/admin/products', '/admin/orders', '/admin/custom-orders', '/admin/coupons', '/admin/shipping', '/admin/settings']) {
    const response = await adminPage.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' })
    check(`admin opens ${path}`, response?.status() === 200 && new URL(adminPage.url()).pathname === path)
  }

  await adminPage.goto(`${BASE}/admin/orders/${orderNumber}`, { waitUntil: 'networkidle' })
  await adminPage.getByRole('button', { name: 'تأیید پرداخت' }).click()
  await adminPage.waitForTimeout(2500)
  const [approved] = await q(`select status, "paidAt" from "order" where "orderNumber" = $1`, [orderNumber])
  check('admin approval marks the order PAID', approved.status === 'PAID' && approved.paidAt, approved.status)

  await page.goto(`${BASE}/account/orders`, { waitUntil: 'networkidle' })
  const accountText = await page.textContent('main')
  check(
    'customer sees the paid order in their account',
    (accountText ?? '').includes(orderNumber) && (accountText ?? '').includes('پرداخت تأیید شد'),
  )

  const blocked = await page.goto(`${BASE}/admin`, { waitUntil: 'domcontentloaded' })
  check(
    'a Google customer is sent to the staff login, not into /admin',
    new URL(page.url()).pathname === '/admin/login',
    `${blocked?.status()} ${page.url()}`,
  )

  // --- Admin: cancel restores stock ---------------------------------------

  await adminPage.goto(`${BASE}/admin/orders/${orderNumber}`, { waitUntil: 'networkidle' })
  await adminPage.locator('select[name="status"]').selectOption('CANCELLED')
  await adminPage.locator('select[name="status"]').locator('xpath=ancestor::form').getByRole('button').click()
  await adminPage.waitForTimeout(2500)
  check('cancelling restores stock', (await stockNow()) === 5, `stock ${await stockNow()}`)

  await shopper.close()
  await adminContext.close()

  // --- Two buyers, one box ------------------------------------------------

  await setStock(1)
  const racers = await Promise.all([contextFor(), contextFor()])
  const pages = await Promise.all(racers.map((c) => c.newPage()))
  for (const p of pages) {
    await addToCart(p)
    await p.goto(`${BASE}/checkout`, { waitUntil: 'networkidle' })
    await fillCheckout(p)
  }

  await Promise.all(pages.map((p) => p.getByRole('button', { name: 'ثبت سفارش' }).click()))
  await Promise.all(pages.map((p) => p.waitForTimeout(8000)))

  const placed = pages.filter((p) => /\/order\/LC-/.test(p.url())).length
  const raceOrders = await q(
    `select count(*)::int as n from "order" where "customerPhone" = $1 and "createdAt" >= $2::timestamptz and "userId" is null`,
    [PHONE, STARTED],
  )
  check('only one of two simultaneous buyers gets the last box', placed === 1 && raceOrders[0].n === 1, `${placed} confirmations, ${raceOrders[0].n} orders`)
  check('stock never goes negative', (await stockNow()) === 0, `stock ${await stockNow()}`)

  await Promise.all(racers.map((c) => c.close()))
} catch (error) {
  console.error(error)
  failures.push(String(error?.message ?? error))
} finally {
  // --- Clean up everything this run created -------------------------------

  const receipts = await q(
    `select p."receiptUrl" from payment p join "order" o on o.id = p."orderId"
     where o."customerPhone" = $1 and o."createdAt" >= $2::timestamptz and p."receiptUrl" is not null`,
    [PHONE, STARTED],
  )
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const bucket = process.env.SUPABASE_STORAGE_BUCKET ?? 'lillycho'
    const names = receipts
      .map((r) => r.receiptUrl.split(`/object/public/${bucket}/`)[1])
      .filter(Boolean)
    if (names.length) {
      const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false },
      })
      await supabase.storage.from(bucket).remove(names)
    }
  }

  await q(`delete from "order" where "customerPhone" = $1 and "createdAt" >= $2::timestamptz`, [PHONE, STARTED])
  await q(`delete from cart where "createdAt" >= $1::timestamptz and ("userId" is null or "userId" like 'e2e_%')`, [STARTED])
  await q(`delete from coupon where code = $1`, [COUPON])
  await q(`delete from "user" where id like 'e2e_%'`)
  await q(`update product_variant set stock = $1 where id = $2`, [target.stock, target.id])

  await browser.close()
  await db.end()
}

console.log(failures.length ? `\n${failures.length} failures` : '\nAll commerce flows pass.')
if (failures.length) process.exitCode = 1
