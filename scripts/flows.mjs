/**
 * Walks the two flows that actually take an order, end to end, on a phone.
 *
 *   node scripts/flows.mjs
 *
 * Checks that adding to the cart works and survives a reload, that checkout
 * validates its input (placing a real order is scripts/flows-commerce.mjs), that
 * the custom-order builder saves its draft, that the home page works again after
 * leaving it, that lists can be searched, filtered and bought from, and that
 * everything is there without scripts.
 */
import { chromium } from 'playwright'
import { assertTestEnv } from './lib/test-db.mjs'

// It fills carts, so it may only run against the test server.
assertTestEnv()

const BASE = process.env.BASE_URL ?? 'http://localhost:3100'

const browser = await chromium.launch()
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'fa-IR',
})
const page = await context.newPage()

const failures = []
const check = (label, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `  — ${detail}` : ''}`)
  if (!ok) failures.push(label)
}

// --- Cart -------------------------------------------------------------------

await page.goto(`${BASE}/product/chocolate-heart`, { waitUntil: 'networkidle' })
await page.getByRole('button', { name: 'افزودن به سبد', exact: true }).click()
const drawer = page.getByRole('dialog', { name: 'سبد خرید' })
await drawer.waitFor({ timeout: 10_000 }).catch(() => {})
check('cart drawer opens on add', await drawer.isVisible())
check('drawer shows the product', (await drawer.getByText('قلب شکلاتی').count()) > 0)

await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(700)
const badge = await page.getByRole('button', { name: /سبد خرید/ }).first().getAttribute('aria-label')
check('cart survives a reload', /۱/.test(badge ?? ''), badge ?? '(no label)')

// --- Checkout ---------------------------------------------------------------
//
// Validation only: a real order touches stock and the database, and that whole
// path — including payment and admin approval — is scripts/flows-commerce.mjs.

await page.goto(`${BASE}/checkout`, { waitUntil: 'networkidle' })
await page.getByRole('button', { name: 'ثبت سفارش' }).click()
await page.waitForTimeout(800)
check(
  'checkout blocks an empty form',
  (await page.getByRole('alert').count()) >= 1,
  `${await page.getByRole('alert').count()} field errors`,
)
check('checkout shows the server-priced total', /[۰-۹٬,]+ تومان/.test((await page.textContent('body')) ?? ''))

await page.getByLabel('شماره تماس').fill('۱۲۳')
await page.getByLabel('نام و نام خانوادگی').fill('آوا')
await page.getByRole('button', { name: 'ثبت سفارش' }).click()
await page.waitForTimeout(800)
check('checkout rejects a malformed phone', page.url().endsWith('/checkout'))

// --- Custom order -----------------------------------------------------------

await page.goto(`${BASE}/custom-order`, { waitUntil: 'networkidle' })
await page.getByRole('button', { name: 'تولد', exact: true }).click()
await page.getByRole('button', { name: 'بعدی' }).click()
await page.waitForTimeout(300)
await page.getByRole('button', { name: 'کریستال', exact: true }).click()
await page.waitForTimeout(300)

await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(700)
const restored = await page.getByText('تولد').count()
check('custom-order draft survives a reload', restored > 0)

// Step through to the date picker and confirm the lead time is enforced.
for (let i = 0; i < 5; i++) {
  await page.getByRole('button', { name: 'بعدی' }).click()
  await page.waitForTimeout(250)
}
// The calendar opens on the month of the earliest allowed day. Days before it
// in that month are disabled, and so is going back a month — when the earliest
// day is the 1st, the second is the only visible guard, so both count.
const disabledDays = await page.locator('[role="gridcell"]:disabled').count()
const backBlocked = await page.getByRole('button', { name: 'ماه قبل' }).isDisabled()
check(
  'date picker enforces the lead time',
  disabledDays > 0 || backBlocked,
  `${disabledDays} days disabled, previous month ${backBlocked ? 'blocked' : 'open'}`,
)

// --- Route changes ----------------------------------------------------------
//
// After leaving the home page and coming back, the film must follow the scroll
// again and nothing may be left invisible.

await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1500)
await page.getByRole('link', { name: 'سوال‌های پرتکرار', exact: false }).first().click().catch(() => page.goto(`${BASE}/faq`))
await page.waitForTimeout(900)
await page.goBack({ waitUntil: 'networkidle' })
await page.waitForTimeout(1800)

await page.evaluate(() => {
  const max = document.documentElement.scrollHeight - window.innerHeight
  window.scrollTo({ top: max * 0.05, behavior: 'instant' })
})
await page.waitForTimeout(1600)

const afterReturn = await page.evaluate(() => {
  const canvas = document.querySelector('canvas')
  const ctx = canvas?.getContext('2d', { willReadFrequently: true })
  const px = ctx ? [...ctx.getImageData(canvas.width >> 1, canvas.height >> 1, 1, 1).data].slice(0, 3) : null
  const heading = document.querySelector('#hero-heading')?.closest('.hero-words')
  return {
    painted: px ? px.some((c) => c > 12) : false,
    headingOpacity: heading ? getComputedStyle(heading).opacity : null,
    stuck: [...document.querySelectorAll('.arrive')]
      .filter((el) => el.getBoundingClientRect().bottom < window.innerHeight * 0.5)
      .filter((el) => getComputedStyle(el).opacity !== '1').length,
  }
})

check('hero still scrubs after returning to the page', afterReturn.painted)
// On a phone the words make way for the candy, and come back at the top.
await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
await page.waitForTimeout(500)
const atTop = await page.evaluate(() => getComputedStyle(document.querySelector('.hero-words')).opacity)
check(
  'hero words follow the scroll after returning',
  Number(afterReturn.headingOpacity) < 0.5 && Number(atTop) === 1,
  `opacity ${afterReturn.headingOpacity}, then ${atTop} at the top`,
)
check('no section left stuck invisible', afterReturn.stuck === 0, `${afterReturn.stuck} stuck`)

// --- Lists ------------------------------------------------------------------

const count = async () => {
  const label = (await page.getByRole('button', { name: /^سبد خرید/ }).first().getAttribute('aria-label')) ?? ''
  return Number((label.match(/[۰-۹]+/)?.[0] ?? '0').replace(/[۰-۹]/g, (d) => d.charCodeAt(0) & 15))
}
const cards = page.locator('main article')
const names = () => cards.locator('h3').allTextContents()

await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
await page.getByRole('link', { name: 'دیدن محصولات' }).click()
await page.waitForTimeout(1200)
const best = page.locator('#best')
check('«دیدن محصولات» leads to the best sellers', (await best.evaluate((el) => Math.abs(el.getBoundingClientRect().top))) < 120)
check('best sellers are all in stock', (await best.locator('article').count()) > 0 && (await best.getByText('ناموجود').count()) === 0)

await page.waitForTimeout(500)
let before = await count()
await best.getByRole('button', { name: 'افزودن به سبد: باکس شکلات مغزدار' }).click()
await best.getByText('باکس شکلات مغزدار به سبد اضافه شد').waitFor({ state: 'attached', timeout: 10_000 }).catch(() => {})
check('a simple product goes into the cart with one tap', (await count()) === before + 1 && !(await drawer.isVisible()))

before = await count()
await best.getByRole('button', { name: 'افزودن به سبد: خرس شکلاتی' }).click()
const sheet = page.getByRole('dialog', { name: 'انتخاب خرس شکلاتی' })
await sheet.waitFor()
check('a product with options asks first', (await sheet.getByRole('radio').count()) > 1 && (await count()) === before)
await sheet.getByRole('button', { name: 'افزودن به سبد' }).click()
await sheet.waitFor({ state: 'detached', timeout: 10_000 }).catch(() => {})
check('and then goes into the cart', (await count()) === before + 1 && (await sheet.count()) === 0)
await best.getByRole('button', { name: 'افزودن به سبد: خرس شکلاتی' }).click()
await sheet.waitFor()
await page.keyboard.press('Escape')
await page.waitForTimeout(300)
check('Escape closes the options', (await sheet.count()) === 0)

const gifts = page.locator('#gifts')
await gifts.getByRole('button', { name: 'سالگرد' }).click()
check('an occasion shows its gift', (await gifts.getByRole('link').filter({ visible: true }).allTextContents()).join().includes('قلب سورپرایز'))

await page.getByRole('button', { name: /^خبرم کن: / }).first().click()
check('a sold-out flavour offers to tell', await page.getByRole('dialog').getByLabel('ایمیل یا شماره موبایل').isVisible())
await page.keyboard.press('Escape')

await page.getByRole('link', { name: 'جستجو' }).filter({ visible: true }).first().click()
await page.waitForURL('**/products#search')
await page.waitForTimeout(800)
const search = page.getByRole('searchbox')
check('the magnifier leads into the search field', await search.evaluate((el) => el === document.activeElement))
const all = await cards.count()
for (const [label, query, expected] of [
  ['Arabic letters', 'كريستال هندونه', 'کریستال هندونه'],
  ['a missing half-space', 'رنگینکمان', 'پک کریستال رنگین‌کمان'],
  ['Persian digits', '۲۳۵', 'رنگین'],
]) {
  await search.fill(query)
  await page.waitForTimeout(200)
  const found = await names()
  check(`search copes with ${label}`, found.length > 0 && found.length < all && found.some((name) => name.includes(expected)), `${found.length} of ${all}`)
}
await search.fill('ماشین')
await page.waitForTimeout(200)
check('a search without a result says so', (await cards.count()) === 0 && (await page.getByText('چیزی با این مشخصات پیدا نشد').isVisible()))
await page.getByRole('button', { name: 'پاک کردن جستجو و فیلترها' }).click()
check('clearing brings everything back', (await cards.count()) === all)

await page.getByRole('button', { name: 'فقط موجودها' }).click()
const inStock = await cards.count()
check('only what is in stock', inStock > 0 && inStock < all && (await page.locator('main').getByText('ناموجود', { exact: true }).count()) === 0, `${inStock} of ${all}`)
const price = page.getByLabel('قیمت')
await price.selectOption('300000')
const cheap = await cards.locator('p').allTextContents()
const toman = (text) => Number(text.replace(/[۰-۹]/g, (d) => d.charCodeAt(0) & 15).replace(/[^0-9]/g, ''))
check('nothing above the price limit', cheap.length > 0 && cheap.length < inStock && cheap.every((text) => toman(text) <= 300_000), `${cheap.length} left`)
await price.selectOption('0')
await page.getByLabel('ترتیب نمایش').selectOption('cheap')
const sorted = (await cards.locator('p').allTextContents()).map(toman)
check('cheapest first', sorted.every((value, i) => i === 0 || sorted[i - 1] <= value))
await page.goto(`${BASE}/category/chocolates`, { waitUntil: 'networkidle' })
const chocolates = await cards.count()
await page.getByRole('button', { name: 'تلخ', exact: true }).click()
const dark = await cards.count()
check('chocolates can be narrowed to a type', dark > 0 && dark < chocolates, `${dark} of ${chocolates}`)

// --- Without scripts --------------------------------------------------------

const plainContext = await browser.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false, locale: 'fa-IR' })
const plain = await plainContext.newPage()
for (const [path, wanted] of [['/', 8], ['/products', all]]) {
  await plain.goto(`${BASE}${path}`)
  const shown = await plain.locator('main article h3').filter({ visible: true }).count()
  check(`${path} shows its products without JavaScript`, shown >= wanted, `${shown} products`)
}
await plain.goto(`${BASE}/`)
check('and every gift', (await plain.locator('#gifts a').filter({ visible: true }).count()) === (await plain.locator('#gifts a').count()))

await browser.close()
console.log(failures.length ? `\n${failures.length} failures` : '\nAll flows pass.')
if (failures.length) process.exitCode = 1
