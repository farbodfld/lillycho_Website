/**
 * What an outsider sees, against a running test server:
 *
 *   - security headers on a page, an API route and a 404
 *   - the Content-Security-Policy on every kind of page: nothing the site
 *     itself needs is blocked, the eNamad seal loads, the way to ZarinPal is
 *     open, and any other host is refused
 *   - an order number alone opens nothing; receipts are for staff
 *   - buying the last box turns its page to sold out, and letting the unpaid
 *     order expire turns it back, both without a rebuild
 *   - no server secret is in the files the browser downloads
 *
 * eNamad and ZarinPal are stood in for by the test, so nothing leaves the
 * machine; what is being tested is whether the browser is allowed to go there.
 */
import { createHmac, randomBytes } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import dotenv from 'dotenv'
import { chromium } from 'playwright'
import { connectTestDb } from './lib/test-db.mjs'

const BASE = process.env.BASE_URL ?? 'http://localhost:3100'
const db = await connectTestDb()
const q = async (sql, params = []) => (await db.query(sql, params)).rows

let failures = 0
const check = (label, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `  — ${detail}` : ''}`)
  if (!ok) failures++
}
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)
const PHONE = '09130000000'
const uid = () => `e2es_${randomBytes(10).toString('hex')}`

// A one-variant chocolate that no other script uses.
const [target] = await q(`
  select v.id, v.stock, p.slug from product_variant v join product p on p.id = v."productId"
  join category c on c.id = p."categoryId"
  where c.slug = 'chocolates' and p."isActive" and v."isActive"
    and (select count(*) from product_variant w where w."productId" = p.id) = 1
  order by p."sortOrder" desc limit 1`)
const setStock = (n) => q(`update product_variant set stock = $1 where id = $2`, [n, target.id])

const staffId = uid()
const staffToken = randomBytes(24).toString('hex')
await q(
  `insert into "user" (id, name, email, "emailVerified", role, "createdAt", "updatedAt")
   values ($1, 'تست', $1 || '@lillycho.test', true, 'admin', now(), now())`,
  [staffId],
)
await q(
  `insert into session (id, token, "userId", "expiresAt", "createdAt", "updatedAt")
   values ($1, $2, $3, now() + interval '1 hour', now(), now())`,
  [uid(), staffToken, staffId],
)

const browser = await chromium.launch()
const context = () => browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fa-IR' })

/** Reloads until the page says it: a refreshed page is built on the next visit. */
async function eventually(page, name) {
  for (let i = 0; i < 12; i++) {
    await page.goto(`${BASE}/product/${target.slug}`, { waitUntil: 'networkidle' })
    if (await page.getByRole('button', { name, exact: true }).count()) return true
    await page.waitForTimeout(500)
  }
  return false
}

try {
  // --- Headers -------------------------------------------------------------
  for (const path of ['/', '/api/receipts/nope', '/no-such-page']) {
    const { headers } = await fetch(BASE + path)
    const missing = [
      'content-security-policy', 'strict-transport-security', 'x-content-type-options',
      'referrer-policy', 'permissions-policy',
    ].filter((name) => !headers.get(name))
    check(`headers on ${path}`, missing.length === 0, missing.join(', '))
    check(
      `no framing, no X-Powered-By on ${path}`,
      headers.get('content-security-policy')?.includes("frame-ancestors 'none'") && !headers.get('x-powered-by'),
    )
  }

  // --- CSP on real pages ---------------------------------------------------
  const guest = await context()
  const page = await guest.newPage()
  const blocked = []
  page.on('console', (m) => /Content.Security.Policy/i.test(m.text()) && blocked.push(m.text().slice(0, 160)))
  const outside = new Set()
  page.on('request', (r) => {
    const url = new URL(r.url())
    if (/^https?:$/.test(url.protocol) && url.origin !== BASE) outside.add(url.origin)
  })
  for (const path of ['/', '/category/crystals', `/product/${target.slug}`, '/course', '/custom-order', '/cart', '/sign-in', '/contact', '/admin/login']) {
    await page.goto(BASE + path, { waitUntil: 'networkidle' })
  }
  check('nothing the site needs is blocked', blocked.length === 0, blocked.join(' | '))
  check('the browser loads nothing from other hosts', outside.size === 0, [...outside].join(', '))

  await guest.route('https://trustseal.enamad.ir/**', (r) => r.fulfill({ contentType: 'image/png', body: PNG }))
  await guest.route('https://evil.example/**', (r) => r.fulfill({ contentType: 'image/png', body: PNG }))
  await guest.route('https://*.zarinpal.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '<h1>bank</h1>' }))
  const loads = (src) =>
    page.evaluate(
      (url) =>
        new Promise((done) => {
          const img = new Image()
          img.onload = () => done(true)
          img.onerror = () => done(false)
          img.src = url
        }),
      src,
    )
  await page.goto(BASE, { waitUntil: 'networkidle' })
  check('the eNamad seal may load', await loads('https://trustseal.enamad.ir/logo.aspx?id=1'))
  check('an image from anywhere else may not', !(await loads('https://evil.example/x.png')))

  for (const [how, go] of [
    ['a redirect', () => (location.href = 'https://payment.zarinpal.com/pg/StartPay/A1')],
    ['a form', () => {
      const form = document.createElement('form')
      form.action = 'https://sandbox.zarinpal.com/pg/StartPay/A1'
      document.body.append(form)
      form.submit()
    }],
  ]) {
    await page.goto(BASE, { waitUntil: 'networkidle' })
    await page.evaluate(go)
    const arrived = await page.waitForURL(/zarinpal\.com/, { timeout: 8000 }).then(() => true, () => false)
    check(`the buyer can reach ZarinPal by ${how}`, arrived)
  }

  // --- The last box --------------------------------------------------------
  await setStock(1)
  // The stock was set behind the site's back, so the page may still say
  // otherwise; that does not matter, the cart reads the database.
  await page.goto(`${BASE}/product/${target.slug}`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'افزودن به سبد', exact: true }).click()
  await page.getByRole('dialog', { name: 'سبد خرید' }).waitFor({ timeout: 10_000 })
  await page.goto(`${BASE}/checkout`, { waitUntil: 'networkidle' })
  await page.getByLabel('نام و نام خانوادگی').fill('تست امنیت')
  await page.getByLabel('شماره تماس').fill(PHONE)
  await page.locator('[name=province]').selectOption('تهران')
  await page.locator('[name=city]').selectOption('تهران')
  await page.getByLabel('نشانی').fill('خیابان تست، پلاک ۱')
  await page.getByRole('button', { name: 'ثبت سفارش' }).click()
  await page.waitForURL(/\/order\/LC-/, { timeout: 20_000 })
  const orderUrl = page.url()
  const bareUrl = orderUrl.split('?')[0]
  const orderNumber = bareUrl.split('/order/')[1]

  const other = await context()
  const stranger = await other.newPage()
  check('buying the last box makes its page sold out', await eventually(stranger, 'خبرم کن'))

  // --- Order link and receipt ----------------------------------------------
  for (const url of [bareUrl, `${bareUrl}?key=wrong`]) {
    const response = await stranger.goto(url)
    const body = (await stranger.content()).includes('خیابان تست')
    check(`an outsider gets nothing from ${url.includes('key') ? 'a wrong key' : 'the number alone'}`, response.status() === 404 && !body, String(response.status()))
  }
  check('the secret link opens the order', (await stranger.goto(orderUrl)).status() === 200)

  await page.setInputFiles('#receipt', { name: 'big.png', mimeType: 'image/png', buffer: Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]) })
  check('a file that is too big is refused in Persian', await page.getByText('حجم فایل نباید').isVisible())
  // Over the old 1 MB limit, under the new one.
  await page.setInputFiles('#receipt', { name: 'r.png', mimeType: 'image/png', buffer: Buffer.concat([PNG, Buffer.alloc(3 * 1024 * 1024)]) })
  await page.getByRole('button', { name: 'ارسال رسید' }).click()
  await page.getByText('رسیدت دریافت شد').waitFor({ timeout: 20_000 }).catch(() => {})
  const [payment] = await q(
    `select p.id, p."receiptUrl" from payment p join "order" o on o.id = p."orderId" where o."orderNumber" = $1`,
    [orderNumber],
  )
  check('a 3 MB receipt goes through', Boolean(payment.receiptUrl))

  const receipt = `${BASE}/api/receipts/${payment.id}`
  check('a receipt is hidden from outsiders', (await stranger.goto(receipt)).status() === 404)
  check('and from its own customer', (await page.request.get(receipt)).status() === 404)
  check('and is not a public file', (await fetch(`${BASE}/uploads/${payment.receiptUrl}`)).status === 404)
  const staff = await context()
  const signature = createHmac('sha256', process.env.BETTER_AUTH_SECRET).update(staffToken).digest('base64')
  await staff.addCookies([{ name: 'better-auth.session_token', value: encodeURIComponent(`${staffToken}.${signature}`), url: BASE }])
  const seen = await staff.request.get(receipt)
  check('staff can open it', seen.status() === 200 && seen.headers()['content-type'] === 'image/png')

  // --- Time runs out -------------------------------------------------------
  // Back to unpaid and overdue. A visitor merely opening a page has to be
  // enough to free the box and refresh its page.
  await q(`update "order" set status = 'PENDING_PAYMENT', "expiresAt" = now() - interval '1 minute' where "orderNumber" = $1`, [orderNumber])
  check('an expired order puts its box back on sale', await eventually(stranger, 'افزودن به سبد'))
  const [expired] = await q(`select status from "order" where "orderNumber" = $1`, [orderNumber])
  check('and is cancelled', expired.status === 'CANCELLED', expired.status)

  // The same thing, noticed while the admin list is being rendered.
  await q(`update "order" set status = 'PENDING_PAYMENT', "expiresAt" = now() - interval '1 minute' where "orderNumber" = $1`, [orderNumber])
  const list = await staff.request.get(`${BASE}/admin/orders`)
  const [swept] = await q(`select status from "order" where "orderNumber" = $1`, [orderNumber])
  check('opening the admin orders releases expired ones', list.status() === 200 && swept.status === 'CANCELLED', `${list.status()} ${swept.status}`)

  // --- Secrets -------------------------------------------------------------
  const real = dotenv.config({ quiet: true }).parsed ?? {}
  const secrets = ['DATABASE_URL', 'DIRECT_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'BETTER_AUTH_SECRET', 'GOOGLE_CLIENT_SECRET', 'ADMIN_SETUP_CODE', 'CRON_SECRET', 'RESEND_API_KEY', 'ZARINPAL_MERCHANT_ID']
  const root = join(process.env.NEXT_DIST_DIR ?? '.next', 'static')
  const files = (await readdir(root, { recursive: true, withFileTypes: true })).filter((f) => f.isFile())
  const leaked = new Set()
  for (const file of files) {
    const text = await readFile(join(file.parentPath, file.name), 'latin1')
    for (const name of secrets) {
      if (real[name]?.length > 5 && text.includes(real[name])) leaked.add(name)
    }
    // The test build has no service key to find, so look for code that reads it.
    if (text.includes('SUPABASE_SERVICE_ROLE_KEY')) leaked.add('SUPABASE_SERVICE_ROLE_KEY')
  }
  check(`no secret in the ${files.length} files sent to browsers`, files.length > 0 && leaked.size === 0, [...leaked].join(', '))
} catch (error) {
  console.error(error)
  failures++
} finally {
  await q(`delete from "order" where "customerPhone" = $1`, [PHONE])
  await q(`delete from "user" where id = $1`, [staffId])
  await setStock(target.stock)
  await browser.close()
  await db.end()
}

console.log(failures ? `\n${failures} failures` : '\nAll security flows pass.')
if (failures) process.exitCode = 1
