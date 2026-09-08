/**
 * Walks the two flows that actually take an order, end to end, on a phone.
 *
 *   node scripts/flows.mjs
 *
 * Checks that adding to the cart works and survives a reload, that checkout
 * validates and produces a WhatsApp hand-off carrying the real order text, that
 * the custom-order builder saves its draft, and that a route change leaves no
 * ScrollTriggers behind.
 */
import { chromium } from 'playwright'

const BASE = process.env.BASE_URL ?? 'http://localhost:3111'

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
await page.waitForTimeout(600)

const drawer = page.getByRole('dialog', { name: 'سبد خرید' })
check('cart drawer opens on add', await drawer.isVisible())
check('drawer shows the product', (await drawer.getByText('قلب شکلاتی').count()) > 0)

await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(700)
const badge = await page.getByRole('button', { name: /سبد خرید/ }).first().getAttribute('aria-label')
check('cart survives a reload', /۱/.test(badge ?? ''), badge ?? '(no label)')

// --- Checkout ---------------------------------------------------------------

await page.goto(`${BASE}/checkout`, { waitUntil: 'networkidle' })
await page.getByRole('button', { name: 'آماده‌سازی سفارش' }).click()
await page.waitForTimeout(400)
check(
  'checkout blocks an empty form',
  (await page.getByRole('alert').count()) >= 2,
  `${await page.getByRole('alert').count()} field errors`,
)

await page.getByLabel('نام').fill('آوا')
await page.getByLabel('شماره تماس').fill('۰۹۱۲۳۴۵۶۷۸۹')
await page.getByRole('button', { name: 'آماده‌سازی سفارش' }).click()
await page.waitForTimeout(1200)

const whatsapp = await page.getByRole('link', { name: 'ارسال در واتساپ' }).getAttribute('href')
const summary = decodeURIComponent((whatsapp ?? '').split('text=')[1] ?? '')
check('checkout produces a WhatsApp hand-off', (whatsapp ?? '').startsWith('https://wa.me/989202836306'))
check('hand-off carries the product', summary.includes('قلب شکلاتی'))
check('hand-off carries the contact', summary.includes('آوا') && summary.includes('۰۹۱۲۳۴۵۶۷۸۹'))
check('hand-off prices in Persian تومان', /[۰-۹,]+ تومان/.test(summary))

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
const disabledDays = await page.locator('[role="gridcell"]:disabled').count()
check('date picker enforces the lead time', disabledDays > 0, `${disabledDays} days disabled`)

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
  const heading = document.querySelector('#hero-heading')?.closest('[style*="clip-path"]')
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
check(
  'hero copy still reveals after returning',
  Number(afterReturn.headingOpacity ?? 0) > 0.5,
  `opacity ${afterReturn.headingOpacity}`,
)
check('no section left stuck invisible', afterReturn.stuck === 0, `${afterReturn.stuck} stuck`)

await browser.close()
console.log(failures.length ? `\n${failures.length} failures` : '\nAll flows pass.')
if (failures.length) process.exitCode = 1
