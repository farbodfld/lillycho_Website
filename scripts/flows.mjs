/**
 * Walks the two flows that actually take an order, end to end, on a phone.
 *
 *   node scripts/flows.mjs
 *
 * Checks that adding to the cart works and survives a reload, that checkout
 * validates its input (placing a real order is scripts/flows-commerce.mjs), that
 * the custom-order builder saves its draft, and that a route change leaves no
 * ScrollTriggers behind.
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
await page.getByRole('button', { name: 'افزودن به سبد خرید' }).click()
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
// GSAP is bundled, not global, so the trigger registry cannot be counted from
// the page. What can be checked is the symptom a leak would cause: after
// leaving the home page and coming back, the hero must scrub and the sections
// must still resolve. Stale triggers from the first mount would fight the new
// ones and leave the canvas or the entrances stuck.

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
    // Only sections the reader has actually reached count. Anything still
    // below the fold is meant to be at opacity 0, waiting its turn.
    stuck: [...document.querySelectorAll('[data-animate][data-animate-ready]')]
      .filter((section) => section.getBoundingClientRect().top < window.innerHeight * 0.5)
      .flatMap((section) => [...section.querySelectorAll('[data-reveal], [data-line]')])
      .filter((el) => getComputedStyle(el).opacity === '0').length,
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

await browser.close()
console.log(failures.length ? `\n${failures.length} failures` : '\nAll flows pass.')
if (failures.length) process.exitCode = 1
