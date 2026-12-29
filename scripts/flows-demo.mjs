/**
 * The demo as a visitor sees it: a full purchase through the mock gateway, each
 * thing the pretend bank can do, and what the admin panel shows afterwards.
 *
 * Runs against a server with PAYMENT_DRIVER=mock (DEMO_URL). Started by
 * scripts/test-all.mjs; uses the `test` schema only.
 */
import { createHmac, randomBytes } from 'node:crypto'
import { chromium } from 'playwright'
import { connectTestDb } from './lib/test-db.mjs'

const BASE = process.env.DEMO_URL ?? 'http://localhost:3101'
const db = await connectTestDb()
const q = async (sql, params = []) => (await db.query(sql, params)).rows
const failures = []
const check = (label, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${!ok && detail ? `  — ${detail}` : ''}`)
  if (!ok) failures.push(label)
}

const RUN = randomBytes(3).toString('hex')
const id = () => `e2e_${randomBytes(10).toString('hex')}`
const [variant] = await q(
  `select v.id, v.stock, p.slug from product_variant v join product p on p.id = v."productId"
   where v.stock >= 6 and v."isActive" and p."isActive" and not p."isDigital"
   and (select count(*) from product_variant x where x."productId" = p.id) = 1
   order by p.slug desc limit 1`,
)
const stock = async () => (await q('select stock from product_variant where id = $1', [variant.id]))[0].stock

const browser = await chromium.launch()
const orders = []

/** Buys one item as a new guest and stops at the mock gateway. */
async function toTheBank(index) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fa-IR' })
  const page = await context.newPage()
  const token = `e2e-${RUN}-${index}`
  const [cart] = await q(
    `insert into cart (id, token, "updatedAt") values ($1, $2, now()) returning id`, [id(), token])
  await q(`insert into cart_item (id, "cartId", "variantId", quantity) values ($1, $2, $3, 1)`, [id(), cart.id, variant.id])
  await context.addCookies([{ name: 'lillycho.cart', value: token, url: BASE }])
  await page.goto(`${BASE}/checkout`)
  await page.fill('[name=customerName]', 'خریدار نمایشی')
  await page.fill('[name=customerPhone]', `0912${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`)
  await page.selectOption('[name=province]', 'تهران')
  await page.selectOption('[name=city]', 'تهران')
  await page.fill('[name=line1]', 'خیابان نمایشی، پلاک ۱')
  if (index === 0) {
    check('checkout says no money will move', (await page.textContent('main')).includes('هیچ پولی جابه‌جا نمی‌شه'))
  }
  await page.getByRole('button', { name: 'ثبت سفارش' }).click()
  await page.waitForURL(/\/mock-gateway\/TEST-/, { timeout: 30_000 })
  const orderNumber = (await page.textContent('main')).match(/LC-[A-Z0-9]{6}/)[0]
  orders.push(orderNumber)
  const choose = async (value) => {
    await page.click(`button[value="${value}"]`)
    if (value !== 'close') await page.waitForURL(/\/order\/LC-/, { timeout: 30_000 })
  }
  const status = async () =>
    (await q(`select o.status, p.status as payment from "order" o join payment p on p."orderId" = o.id where "orderNumber" = $1`, [orderNumber]))[0]
  const text = () => page.textContent('main')
  return { context, page, orderNumber, choose, status, text }
}

try {
  const before = await stock()
  const [paid, cancelled, failed, silent, closed] = await Promise.all([0, 1, 2, 3, 4].map(toTheBank))
  check('five orders hold five items', (await stock()) === before - 5)
  check('the gateway page is labelled as a test', (await paid.text()).includes('پرداخت آزمایشی'))
  check(
    'the page fits a phone',
    await paid.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
  )
  const badge = paid.page.getByRole('button', { name: /^سبد خرید/ }).first()
  check('the cart badge is empty once the order is placed, without a reload',
    await paid.page.waitForFunction(() => [...document.querySelectorAll('header [aria-label^="سبد خرید"]')].every((el) => el.getAttribute('aria-label') === 'سبد خرید'), null, { timeout: 8000 }).then(() => true, () => false),
    await badge.getAttribute('aria-label').catch(() => 'no badge'))
  if (process.env.SHOTS) await paid.page.screenshot({ path: `${process.env.SHOTS}/gateway.png`, fullPage: true })

  await Promise.all([
    (async () => {
      await paid.choose('pay')
      const now = await paid.status()
      check('pay: the order is paid', now.status === 'PAID' && now.payment === 'APPROVED', JSON.stringify(now))
      const steps = await paid.page.textContent('ol[aria-label="مراحل سفارش"]')
      check('a gateway order has no receipt step', !steps.includes('در حال بررسی رسید') && steps.includes('پرداخت تأیید شد'), steps)
      check('every page says it is a demo', (await paid.page.textContent('body')).includes('نسخه‌ی نمایشی'))
    })(),
    (async () => {
      await cancelled.choose('cancel')
      const now = await cancelled.status()
      check('cancel: the order waits and can be paid again', now.status === 'PENDING_PAYMENT' && (await cancelled.text()).includes('تلاش دوباره'))
      await cancelled.page.click('text=تلاش دوباره')
      await cancelled.page.waitForURL(/\/mock-gateway\/TEST-/, { timeout: 30_000 })
      await cancelled.choose('pay')
      check('cancel, then retry and pay: paid', (await q(`select status from "order" where "orderNumber" = $1`, [cancelled.orderNumber]))[0].status === 'PAID')
    })(),
    (async () => {
      await failed.choose('fail')
      const now = await failed.status()
      check('fail: not paid, and the page says so', now.status === 'PENDING_PAYMENT' && now.payment === 'FAILED' && (await failed.text()).includes('پرداخت آنلاین انجام نشد'))
    })(),
    (async () => {
      await silent.choose('silent')
      const now = await silent.status()
      check('gateway not reachable: kept open, buyer told not to pay twice', now.status === 'PENDING_PAYMENT' && now.payment === 'PENDING' && (await silent.text()).includes('دوباره پرداخت نکن'))
      await q(`update mock_bank_payment set "silentUntil" = now() - interval '1 minute' where authority = (select authority from payment p join "order" o on o.id = p."orderId" where "orderNumber" = $1)`, [silent.orderNumber])
      await silent.page.reload()
      check('gateway answers again: paid', (await silent.status()).status === 'PAID')
    })(),
    (async () => {
      await closed.choose('close')
      await closed.page.waitForSelector('button[value="skip-wait"]')
      const now = await closed.status()
      check('paid, then closed the browser: the shop does not know yet', now.status === 'PENDING_PAYMENT' && now.payment === 'PENDING')
      if (process.env.SHOTS) await closed.page.screenshot({ path: `${process.env.SHOTS}/closed.png`, fullPage: true })
      await closed.choose('skip-wait')
      check('half an hour later: paid, not cancelled', (await closed.status()).status === 'PAID', JSON.stringify(await closed.status()))
    })(),
  ])
  check('stock is taken once per order', (await stock()) === before - 5)

  // What the brand's owner sees.
  const userId = id()
  const token = randomBytes(24).toString('hex')
  await q(`insert into "user" (id, name, email, "emailVerified", role, "createdAt", "updatedAt") values ($1, 'تست', $2, true, 'admin', now(), now())`, [userId, `e2e-demo-${RUN}@lillycho.test`])
  await q(`insert into session (id, token, "userId", "expiresAt", "createdAt", "updatedAt") values ($1, $2, $3, now() + interval '1 hour', now(), now())`, [id(), token, userId])
  const signature = createHmac('sha256', process.env.BETTER_AUTH_SECRET).update(token).digest('base64')
  const staff = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'fa-IR' })
  await staff.addCookies([{ name: 'better-auth.session_token', value: encodeURIComponent(`${token}.${signature}`), url: BASE }])
  const panel = await staff.newPage()
  await panel.goto(`${BASE}/admin/orders`)
  const row = await panel.locator('tr', { hasText: paid.orderNumber }).textContent()
  await panel.goto(`${BASE}/admin`, { waitUntil: 'networkidle' })
  check('the dashboard keeps test sales on their own line', /فروش تأییدشده\s*[۰-۹,٬]+ تومان\s*آزمایشی: [۰-۹,٬]+ تومان/.test(await panel.textContent('main')))
  check('the panel marks the order as a test', row.includes('آزمایشی') && row.includes('پرداخت'), row)
  await panel.goto(`${BASE}/admin/messages`)
  const list = await panel.textContent('main')
  check('the panel lists the customer messages', list.includes(`سفارش ${paid.orderNumber} ثبت شد`) && list.includes(`پرداخت سفارش ${paid.orderNumber} تأیید شد`))
  check('and the owner message', list.includes(`سفارش جدید ${paid.orderNumber} — پرداخت شده`))
  if (process.env.SHOTS) {
    await panel.locator('summary').first().click()
    await panel.screenshot({ path: `${process.env.SHOTS}/messages.png` })
  }

  // The two pages Google asks for, and one rule about when to pay.
  const read = async (path) => (await (await fetch(BASE + path)).text()).replaceAll('&quot;', '"')
  const [home, privacy, terms, faq, product, cartPage, course] = await Promise.all(
    ['/', '/privacy', '/terms', '/faq', '/product/' + variant.slug, '/cart', '/course'].map(read),
  )
  check('the footer links to privacy and terms', home.includes('href="/privacy"') && home.includes('href="/terms"'))
  check('both say this is a demo', [privacy, terms].every((html) => html.includes('این سایت فعلاً نسخه‌ی نمایشیه')))
  check('ready products are paid at checkout, on every page that says when',
    [terms, faq, product].every((html) => html.includes('موقع ثبت سفارش پرداخت می‌کنی')) &&
    [home, terms, faq, product, cartPage, course].every((html) => !/قبل از هماهنگی|پرداخت آنلاین دارید/.test(html)))

  const responses = await Promise.all(['/', '/product/' + variant.slug, '/api/cron/daily', '/no-such-page'].map((path) => fetch(BASE + path)))
  check('every response asks search engines to stay away', responses.every((r) => (r.headers.get('x-robots-tag') ?? '').includes('noindex')))
  check('an unknown gateway address is not found', (await fetch(`${BASE}/mock-gateway/TEST-nothing`)).status === 404)
} catch (error) {
  console.error(error)
  failures.push(String(error))
} finally {
  await browser.close()
  await q(`delete from "order" where "orderNumber" = any($1)`, [orders])
  await q(`delete from cart where token like $1`, [`e2e-${RUN}-%`])
  await q(`delete from "user" where email like $1`, [`e2e-demo-${RUN}@%`])
  await q('update product_variant set stock = $2 where id = $1', [variant.id, variant.stock])
  await db.end()
}
console.log(failures.length ? `\n${failures.length} failed` : '\nThe demo works from cart to panel.')
process.exitCode = failures.length ? 1 : 0
