/**
 * A whole purchase without a mouse, on a phone-sized screen: choose an option,
 * write a gift card, check out, pay. Once card to card and once through the
 * gateway, which is the mock one here.
 *
 *   node scripts/flows-keyboard.mjs
 *
 * Only keys are pressed. Every control has to be reached with Tab, show that it
 * has the focus, and not be hidden behind the buy bar.
 */
import { chromium } from 'playwright'
import { connectTestDb } from './lib/test-db.mjs'

const BASE = process.env.DEMO_URL ?? 'http://localhost:3101'
const SLUG = 'chocolate-bear'
const db = await connectTestDb()
const q = async (sql, params = []) => (await db.query(sql, params)).rows
const failures = []
const check = (label, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${!ok && detail ? `  — ${detail}` : ''}`)
  if (!ok) failures.push(label)
}

const [bank] = await q(`select value from setting where key = 'payment.card_to_card'`)
const CARD = '6037990000000000'
await q(`update setting set value = $1 where key = 'payment.card_to_card'`, [{ ...bank.value, cardNumber: CARD, cardHolder: 'تست' }])
const stock = await q(`select v.id, v.stock from product_variant v join product p on p.id = v."productId" where p.slug = $1`, [SLUG])

const browser = await chromium.launch()
const orders = []

async function purchase(payBy) {
  const name = payBy === 'card' ? 'card to card' : 'gateway'
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fa-IR' })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const page = await context.newPage()
  page.setDefaultTimeout(10_000)
  const hidden = new Set()

  /** Presses Tab until `target` has the focus, and looks at it once it does. */
  const reach = async (target, label) => {
    await target.waitFor({ state: 'attached' })
    for (let i = 0; i < 90; i++) {
      if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) {
        await page.waitForTimeout(80)
        const seen = await target.evaluate((el) => {
          const shown = el.closest('label') ?? el
          const box = shown.getBoundingClientRect()
          const ring = [shown, el].some((node) => getComputedStyle(node).outlineStyle !== 'none' && parseFloat(getComputedStyle(node).outlineWidth) > 0)
          const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
          return { ring, clear: Boolean(top && (shown.contains(top) || top.contains(shown))) }
        })
        if (!seen.ring) hidden.add(`${label}: no focus ring`)
        if (!seen.clear) hidden.add(`${label}: covered`)
        return
      }
      await page.keyboard.press('Tab')
    }
    throw new Error(`${name}: Tab never reaches ${label}`)
  }
  const press = async (target, label, key = 'Enter') => {
    await reach(target, label)
    await page.keyboard.press(key)
  }
  const type = async (label, text) => {
    await reach(page.getByLabel(new RegExp(`^${label}`)), label)
    await page.keyboard.type(text)
  }
  /** Goes down a list to the wanted line. */
  const pick = async (label, text) => {
    const list = page.getByLabel(new RegExp(`^${label}`))
    await reach(list, label)
    for (let i = 0; i < 40 && (await list.inputValue()) !== text; i++) await page.keyboard.press('ArrowDown')
    if ((await list.inputValue()) !== text) throw new Error(`${name}: ${label} is "${await list.inputValue()}"`)
  }

  await page.goto(`${BASE}/product/${SLUG}`, { waitUntil: 'networkidle' })
  // The arrows move between options, and skip what is sold out.
  const options = page.locator('fieldset').first().locator('input')
  await reach(page.locator('fieldset').first().locator('input:checked'), 'the options')
  const first = await page.locator('fieldset').first().locator('input:checked').inputValue()
  if ((await options.count()) > 1) await page.keyboard.press('ArrowDown')
  const chosen = await page.locator('fieldset').first().locator('input:checked').inputValue()
  check(`${name}: the arrow keys change the option`, chosen !== first, `${first} → ${chosen}`)

  await press(page.getByRole('checkbox', { name: /هدیه‌ست/ }), 'the gift tick', 'Space')
  await type('متن کارت پیام', 'تولدت مبارک نازنین!')
  // Back up to the buy button: it comes before the gift card in the page.
  const buy = page.getByRole('button', { name: 'افزودن به سبد', exact: true })
  for (let i = 0; i < 12 && !(await buy.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Shift+Tab')
  await press(buy, 'the buy button')
  const drawer = page.getByRole('dialog', { name: 'سبد خرید' })
  await page.waitForFunction(() => document.querySelector('[role=dialog][aria-label="سبد خرید"]')?.contains(document.activeElement), null, { timeout: 10_000 })
  await press(drawer.getByRole('link', { name: 'ادامه‌ی سفارش' }), 'the way to checkout')
  await page.waitForURL('**/checkout')
  await page.waitForLoadState('networkidle')

  const text = page.getByLabel('متن کارت پیام')
  check(`${name}: the gift text comes along to checkout`, (await text.inputValue()) === 'تولدت مبارک نازنین!')

  // Sent empty: every missing field is named, and the first one has the focus.
  await press(page.getByRole('button', { name: 'ثبت سفارش' }), 'the order button')
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-invalid') === 'true', null, { timeout: 10_000 })
  const wrong = await page.locator('main [aria-invalid=true]').count()
  check(`${name}: an empty form names every missing field at once`, wrong === 5, `${wrong} fields`)
  check(`${name}: and goes to the first one`, (await page.evaluate(() => document.activeElement.getAttribute('name'))) === 'customerName')

  await page.keyboard.type('خریدار صفحه‌کلید')
  await type('شماره تماس', '۰۹۱۲۰۰۰۰۰۰۷')
  await pick('استان', 'فارس')
  await pick('شهر', 'شیراز')
  await type('نشانی', 'خیابان تست، پلاک ۱')
  check(`${name}: a corrected field is no longer marked`, (await page.locator('main [aria-invalid=true]').count()) === 0)
  const online = page.getByRole('radio', { name: /پرداخت آنلاین/ })
  check(`${name}: the gateway is the first choice`, await online.isChecked())
  await reach(online, 'the ways to pay')
  if (payBy === 'card') {
    await page.keyboard.press('ArrowDown')
    check(`${name}: chosen with the arrow keys`, await page.getByRole('radio', { name: /کارت به کارت/ }).isChecked())
  }
  const total = await page.locator('aside').textContent()
  // The cart answers late on the pages after this one. The old number of items
  // must not be on them in the meantime.
  let late = 0
  await page.route(/\/(order|mock-gateway)\//, async (route) => {
    if (route.request().method() === 'POST' && late++ === 0) await new Promise((done) => setTimeout(done, 1500))
    await route.continue()
  })
  const badge = () => page.locator('.site-header button[aria-label^="سبد خرید"]').getAttribute('aria-label')
  await press(page.getByRole('button', { name: 'ثبت سفارش' }), 'the order button')

  if (payBy === 'online') {
    await page.waitForURL(/\/mock-gateway\/TEST-/, { timeout: 30_000 })
    check('gateway: the cart shows no old number', (await badge()) === 'سبد خرید', await badge())
    await press(page.locator('button[value=pay]'), 'the bank’s pay button')
  }
  await page.waitForURL(/\/order\/LC-/, { timeout: 30_000 })
  check(`${name}: no old number on the order page`, (await badge()) === 'سبد خرید', await badge())
  await page.waitForLoadState('networkidle')
  const number = page.url().match(/LC-[A-Z0-9]+/)[0]
  orders.push(number)
  const [order] = await q(
    `select o.*, p.provider, p.status as payment from "order" o join payment p on p."orderId" = o.id where "orderNumber" = $1`, [number])
  check(`${name}: the order keeps the gift text and the address`,
    order.giftNoteFa === 'تولدت مبارک نازنین!' && order.addressSnapshot.province === 'فارس' && order.addressSnapshot.city === 'شیراز')
  check(`${name}: the total on the form is the total of the order`, total.includes(`${order.totalToman.toLocaleString('en-US').replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d])} تومان`))
  check(`${name}: the order page shows the gift text`, (await page.textContent('main')).includes('تولدت مبارک نازنین!'))

  if (payBy === 'online') {
    check('gateway: the order is paid', order.status === 'PAID' && order.payment === 'APPROVED', `${order.status} ${order.payment}`)
  } else {
    check('card to card: the order waits for the transfer', order.status === 'PENDING_PAYMENT' && order.provider === 'CARD_TO_CARD', `${order.status} ${order.provider}`)
    await press(page.getByRole('button', { name: 'کپی شماره کارت' }), 'the copy button')
    await page.getByRole('status').filter({ hasText: 'کپی شد' }).waitFor({ state: 'attached', timeout: 5000 })
    check('card to card: the button copies the plain number', (await page.evaluate(() => navigator.clipboard.readText())) === CARD)
    await reach(page.locator('#receipt'), 'the receipt field')
  }
  check(`${name}: every stop shows its focus and is not covered`, hidden.size === 0, [...hidden].join('; '))
  await context.close()
}

try {
  // One after the other: they buy the same product and share the clipboard.
  for (const payBy of ['online', 'card']) await purchase(payBy)
} catch (error) {
  console.error(error)
  failures.push(String(error))
} finally {
  await browser.close()
  await q(`delete from "order" where "orderNumber" = any($1)`, [orders])
  await q(`update setting set value = $1 where key = 'payment.card_to_card'`, [bank.value])
  for (const variant of stock) await q('update product_variant set stock = $2 where id = $1', [variant.id, variant.stock])
  await db.end()
}
console.log(failures.length ? `\n${failures.length} failed` : '\nA purchase needs no mouse.')
process.exitCode = failures.length ? 1 : 0
