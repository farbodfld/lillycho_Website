/**
 * Screenshots the running site at real viewports, for visual QA.
 *
 *   node scripts/shots.mjs <path> [scrollFraction ...]
 *
 * Example:
 *   node scripts/shots.mjs / 0 0.15 0.4
 *
 * Writes .tmp-shots/<viewport>-<fraction>.png. Both viewports are checked
 * because the majority of this audience arrives from Instagram on a phone.
 */
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'

const BASE = process.env.BASE_URL ?? 'http://localhost:3000'
const OUT = join(process.cwd(), '.tmp-shots')

const VIEWPORTS = [
  { name: 'iphone', width: 390, height: 844, dpr: 3 },
  { name: 'desktop', width: 1440, height: 900, dpr: 2 },
]

const path = process.argv[2] ?? '/'
const fractions = process.argv.slice(3).map(Number)
const stops = fractions.length ? fractions : [0]
const reduced = process.env.REDUCED === '1'

mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch()
const slug = path.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home'

for (const vp of VIEWPORTS) {
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: vp.dpr,
    isMobile: vp.name === 'iphone',
    hasTouch: vp.name === 'iphone',
    locale: 'fa-IR',
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  })
  const page = await context.newPage()

  const errors = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(String(e)))

  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle', timeout: 60_000 })
  await page.waitForTimeout(1200)

  for (const fraction of stops) {
    if (fraction > 0) {
      await page.evaluate((f) => {
        const max = document.documentElement.scrollHeight - window.innerHeight
        window.scrollTo({ top: max * f, behavior: 'instant' })
      }, fraction)
      // Let Lenis settle and the scrub catch up.
      await page.waitForTimeout(1400)
    }
    const name = `${slug}-${vp.name}${reduced ? '-reduced' : ''}-${String(fraction).replace('.', '_')}.png`
    await page.screenshot({ path: join(OUT, name) })
    console.log(`  ${name}`)
  }

  // Horizontal overflow is a hard failure on a phone.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  if (overflow > 0) console.log(`  ! ${vp.name}: ${overflow}px horizontal overflow`)
  if (errors.length) console.log(`  ! ${vp.name} console errors:\n    ${errors.join('\n    ')}`)

  await context.close()
}

await browser.close()
