/**
 * Checks every route at every supported width for horizontal overflow,
 * under-sized touch targets, and console errors.
 *
 *   node scripts/responsive.mjs
 *
 * Exits non-zero on any failure, so it can gate a release.
 */
import { chromium } from 'playwright'

const BASE = process.env.BASE_URL ?? 'http://localhost:3100'

const WIDTHS = [320, 390, 768, 1024, 1440, 2560]

const ROUTES = [
  '/',
  '/products',
  '/category/crystals',
  '/category/chocolates',
  '/category/courses',
  '/product/crystal-watermelon',
  '/product/chocolate-heart',
  '/course',
  '/about',
  '/faq',
  '/terms',
  '/privacy',
  '/shipping',
  '/guides/edible-crystal',
  '/guides/crystal-storage',
  '/contact',
  '/custom-order',
  '/cart',
  '/checkout',
  '/sign-in',
]

/** Anything a finger has to hit must be at least this tall and wide. */
const MIN_TARGET = 44

const browser = await chromium.launch()
let failures = 0

async function checkRoute(route) {
  const problems = []

  for (const width of WIDTHS) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      deviceScaleFactor: 1,
      isMobile: width <= 430,
      hasTouch: width <= 430,
      locale: 'fa-IR',
    })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(String(e).split('\n')[0]))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text().split('\n')[0]))

    await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle', timeout: 60_000 })
    await page.waitForTimeout(700)

    const result = await page.evaluate((min) => {
      const doc = document.documentElement
      const overflow = doc.scrollWidth - doc.clientWidth

      // Only visible, in-flow controls count; a collapsed menu is not a target.
      const small = []
      for (const el of document.querySelectorAll('a, button, input, select, textarea, summary, [role="gridcell"]')) {
        const r = el.getBoundingClientRect()
        if (r.width === 0 || r.height === 0) continue
        if (getComputedStyle(el).visibility === 'hidden') continue
        // Visually hidden controls (the skip link) are full size once focused.
        if (r.width <= 1 && r.height <= 1) continue
        // What has to be 44px is the *activatable* area. A checkbox wrapped in
        // its label is hit by tapping the label, so that is what gets measured.
        const label = el.closest('label')
        const box = label ? label.getBoundingClientRect() : r
        const w = Math.max(r.width, box.width)
        const h = Math.max(r.height, box.height)

        if (h < min - 0.5 || w < min - 0.5) {
          small.push(`${el.tagName.toLowerCase()} ${Math.round(w)}x${Math.round(h)} "${(el.textContent ?? '').trim().slice(0, 22)}"`)
        }
      }
      return { overflow, small: [...new Set(small)].slice(0, 4) }
    }, MIN_TARGET)

    if (result.overflow > 0) problems.push(`${width}px: ${result.overflow}px horizontal overflow`)
    for (const s of result.small) problems.push(`${width}px: target ${s}`)
    for (const e of [...new Set(errors)]) problems.push(`${width}px: console ${e.slice(0, 100)}`)

    await context.close()
  }

  if (problems.length) {
    failures += problems.length
    console.log(`FAIL ${route}`)
    for (const p of problems) console.log(`     ${p}`)
  } else {
    console.log(`ok   ${route}`)
  }
}

// Three pages at a time: faster, without starving the server beside it.
const queue = [...ROUTES]
await Promise.all(
  Array.from({ length: 3 }, async () => {
    for (let route = queue.shift(); route; route = queue.shift()) await checkRoute(route)
  }),
)

// The menu at the top: every item on one line, at every width that shows it.
{
  const page = await (await browser.newContext({ locale: 'fa-IR' })).newPage()
  await page.goto(`${BASE}/faq`, { waitUntil: 'networkidle' })
  const problems = []
  for (let width = 960; width <= 1600; width += 20) {
    await page.setViewportSize({ width, height: 800 })
    const { items, wrapped, outside } = await page.evaluate(() => {
      const links = [...document.querySelectorAll('.site-header nav a')].filter((el) => el.getBoundingClientRect().height > 0)
      const lines = (el) => {
        const range = document.createRange()
        range.selectNodeContents(el)
        return new Set([...range.getClientRects()].map((box) => Math.round(box.top))).size
      }
      return {
        items: links.length,
        wrapped: links.filter((el) => lines(el) > 1).map((el) => el.textContent),
        outside: document.querySelector('.site-header').scrollWidth - innerWidth,
      }
    })
    if (wrapped.length) problems.push(`${width}px: on two lines: ${wrapped.join('، ')}`)
    if (outside > 0) problems.push(`${width}px: the header is ${outside}px too wide`)
    if (width >= 1280 && !items) problems.push(`${width}px: no menu`)
    if (width < 1280 && !items && !(await page.getByRole('button', { name: 'باز کردن منو' }).isVisible())) problems.push(`${width}px: neither menu`)
  }
  failures += problems.length
  console.log(problems.length ? `FAIL the menu\n     ${problems.join('\n     ')}` : 'ok   the menu keeps every item on one line, 960 to 1600px')
}

await browser.close()
console.log(failures ? `\n${failures} problems` : '\nAll routes clean at every width.')
if (failures) process.exitCode = 1
