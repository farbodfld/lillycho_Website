/**
 * The film on the home page: what it looks like at each width, what it costs a
 * visitor who never scrolls, and how smoothly it follows a finger.
 *
 *   node scripts/flows-hero.mjs            everything
 *   node scripts/flows-hero.mjs smooth     only the smoothness, on a quiet machine
 *   node scripts/flows-hero.mjs header     only the header over it
 *
 * Reads the public home page only. SHOTS=<folder> keeps the screenshots.
 */
import { chromium } from 'playwright'
import sharp from 'sharp'

const BASE = process.env.BASE_URL ?? 'http://localhost:3100'
const only = process.argv[2]
const SCREENS = [
  [320, 568], [390, 664], [390, 844], [768, 1024], [1024, 768], [1440, 900], [1920, 1080], [2560, 1440],
]
const failures = []
const check = (label, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `  — ${detail}` : ''}`)
  if (!ok) failures.push(label)
}
const browser = await chromium.launch()
const open = async (options, script = true) => {
  const context = await browser.newContext({ locale: 'fa-IR', javaScriptEnabled: script, ...options })
  return context.newPage()
}

/** Scrolls to a point of the pin and waits until that very frame can be there. */
const seek = async (page, progress) => {
  await page.evaluate((to) => {
    const hero = document.querySelector('.hero')
    window.scrollTo({ top: to * (hero.offsetHeight - innerHeight), behavior: 'instant' })
  }, progress)
  await page.waitForTimeout(350)
}

/** The candy is far more colourful than the purple and pink around it. */
const isCandy = (r, g, b) =>
  (r - b > 60 && Math.max(r, g, b) - Math.min(r, g, b) > 110) || (g - r > 30 && g > b)

async function candyUnder(page, boxes) {
  const { data, info } = await sharp(await page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  return boxes.map(({ x, y, width, height }) => {
    let candy = 0
    let all = 0
    for (let row = Math.max(0, Math.round(y)); row < Math.min(info.height, y + height); row += 2) {
      for (let column = Math.max(0, Math.round(x)); column < Math.min(info.width, x + width); column += 2) {
        const at = (row * info.width + column) * 3
        all += 1
        if (isCandy(data[at], data[at + 1], data[at + 2])) candy += 1
      }
    }
    return all ? candy / all : 0
  })
}

async function look([width, height]) {
  const page = await open({ viewport: { width, height } })
  const errors = []
  page.on('pageerror', (error) => errors.push(String(error)))
  await page.goto(BASE, { waitUntil: 'networkidle' })
  const name = `${width}x${height}`
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/hero-${name}-0.png` })

  // Everything on the first screen, and nothing on top of each other.
  const first = await page.evaluate(() => {
    const box = (selector) => document.querySelector(selector).getBoundingClientRect()
    const header = box('header').bottom
    const parts = ['.hero h1', '.hero-words p', '.hero-actions a:first-child', '.hero-actions a:last-child'].map(box)
    return {
      fits: parts.every((part) => part.top >= header && part.bottom <= innerHeight && part.left >= 0 && part.right <= innerWidth),
      sideways: document.documentElement.scrollWidth > innerWidth,
    }
  })
  check(`${name}: headline, line and both buttons on the first screen`, first.fits && !first.sideways)

  // Load the whole film, then walk through it.
  await page.mouse.move(width / 2, height / 2)
  await seek(page, 0.02)
  await page.waitForLoadState('networkidle')
  const holes = []
  const covered = []
  for (const progress of [0, 0.12, 0.24, 0.36, 0.48, 0.6, 0.7, 0.8, 0.9, 1]) {
    await seek(page, progress)
    const state = await page.evaluate(() => {
      const round = (box) => ({ x: box.left, y: box.top, width: box.width, height: box.height, right: box.right, bottom: box.bottom })
      const box = (selector) => round(document.querySelector(selector).getBoundingClientRect())
      const canvas = document.querySelector('.hero canvas')
      return {
        stage: box('.hero-stage'), film: box('.hero-film'), canvas: box('.hero canvas'), image: box('.hero img'),
        shown: getComputedStyle(canvas).opacity === '1',
        words: Number(getComputedStyle(document.querySelector('.hero-words')).opacity),
        texts: ['.hero h1', '.hero-words p'].map(box), actions: box('.hero-actions'), header: box('header').bottom,
      }
    })
    const { stage, film, canvas, image } = state
    const edge = 0.6
    if (film.x > stage.x + edge || film.y > stage.y + edge || film.right < stage.right - edge || film.bottom < stage.bottom - edge) holes.push(progress)
    if (['x', 'y', 'width', 'height'].some((side) => Math.abs(canvas[side] - image[side]) > edge)) holes.push(`canvas ${progress}`)
    if (!state.shown) holes.push(`no canvas ${progress}`)
    if (process.env.SHOTS && [0.36, 0.6, 1].includes(progress)) await page.screenshot({ path: `${process.env.SHOTS}/hero-${name}-${progress * 100}.png` })

    // What is under the words, without the words.
    await page.addStyleTag({ content: '.hero-copy,.hero-shade,.hero-cue,header{visibility:hidden!important}' }).then((tag) => tag.evaluate((node) => (node.id = 'bare')))
    const visible = [...(state.words > 0.25 ? state.texts : []), state.actions]
    const shares = await candyUnder(page, visible)
    if (shares.some((share) => share > 0.01)) covered.push(`${progress}: ${shares.map((share) => `${(share * 100).toFixed(1)}%`).join(' ')}`)
    await page.evaluate(() => document.getElementById('bare').remove())
    if (state.actions.y < state.header - 1 || state.actions.bottom > height) covered.push(`buttons out of reach at ${progress}`)
  }
  check(`${name}: the film reaches every edge, all the way through`, holes.length === 0, holes.join(', '))
  check(`${name}: words and buttons never on the candy`, covered.length === 0, covered.join(' | '))
  check(`${name}: no page errors`, errors.length === 0, errors.join(' | '))
  await page.context().close()
}

/** Everything the browser receives over the network, in bytes. */
async function weigh(label, options) {
  const page = await open(options)
  const client = await page.context().newCDPSession(page)
  await client.send('Network.enable')
  const urls = new Map()
  const sizes = {}
  let total = 0
  client.on('Network.responseReceived', ({ requestId, response }) => urls.set(requestId, new URL(response.url).pathname))
  client.on('Network.loadingFinished', ({ requestId, encodedDataLength }) => {
    const path = urls.get(requestId) ?? ''
    const kind = path.startsWith('/hero/') ? 'film' : /\.woff2$/.test(path) ? 'fonts' : /\.js$/.test(path) ? 'scripts' : /\/_next\/image|\.(png|jpe?g|webp|avif|svg)$/.test(path) ? 'other images' : 'rest'
    sizes[kind] = (sizes[kind] ?? 0) + encodedDataLength
    total += encodedDataLength
  })
  await page.addInitScript(() => {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) window.largest = Math.round(entry.startTime)
    }).observe({ type: 'largest-contentful-paint', buffered: true })
    // Chrome takes a picture that fills the screen exactly for a background and
    // leaves it out of the largest paint, so the poster's own paint is timed.
    new PerformanceObserver((list) => {
      window.poster = Math.round(list.getEntries()[0].renderTime)
    }).observe({ type: 'element', buffered: true })
    new MutationObserver(() => document.querySelector('.hero img')?.setAttribute('elementtiming', 'poster'))
      .observe(document, { childList: true, subtree: true })
  })
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForTimeout(4000)
  const kb = (bytes) => `${Math.round(bytes / 1024)} KB`
  check(`${label}, never scrolling: under 1 MB`, total < 1_000_000, `${kb(total)}: ${Object.entries(sizes).map(([kind, bytes]) => `${kind} ${kb(bytes)}`).join(', ')}`)
  const times = await page.evaluate(() => ({
    poster: window.poster,
    largest: window.largest,
    frame: Math.round(Math.min(...performance.getEntriesByType('resource').filter((entry) => entry.initiatorType === 'fetch' && entry.name.includes('/hero/')).map((entry) => entry.startTime))),
  }))
  check(`${label}: the poster paints with the headline, before any frame is asked for`,
    times.poster <= times.largest + 100 && times.poster < times.frame, `poster ${times.poster} ms, headline ${times.largest} ms, first frame ${times.frame} ms`)
  await page.context().close()
}

/** The header floats over the film, and holds its own space everywhere else. */
async function header() {
  // A host may render a page under another pathname than the visitor's, so the
  // first HTML of the header must not depend on it.
  const markup = async (path) => {
    const html = await (await fetch(BASE + path)).text()
    return html.slice(html.indexOf('<div class="site-header'), html.indexOf('<main'))
  }
  const [home, faq] = await Promise.all([markup('/'), markup('/faq')])
  check('the header has the same HTML with and without the film', home.length > 500 && home === faq)

  for (const [width, height] of [[390, 844], [1440, 900]]) {
    const page = await open({ viewport: { width, height } })
    const state = async () => {
      await page.waitForTimeout(900)
      return page.evaluate(() => {
        const style = (selector) => getComputedStyle(document.querySelector(selector))
        const alpha = style('.site-header header').backgroundColor
        return {
          position: style('.site-header').position,
          clear: alpha === 'rgba(0, 0, 0, 0)' || alpha === 'transparent',
          main: Math.round(document.querySelector('main').getBoundingClientRect().top + scrollY),
        }
      })
    }
    const over = (s) => s.position === 'fixed' && s.clear && s.main === 0
    const apart = (s) => s.position === 'sticky' && !s.clear && s.main > 50
    const steps = []
    await page.goto(BASE, { waitUntil: 'networkidle' })
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/header-${width}.png` })
    steps.push(['home', over(await state())])
    await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }))
    await page.locator('footer a[href="/faq"]').first().click()
    await page.waitForURL('**/faq')
    steps.push(['to /faq', apart(await state())])
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/header-${width}-faq.png` })
    await page.locator('.site-header a[href="/"]').click()
    await page.waitForURL((url) => url.pathname === '/')
    steps.push(['back by the logo', over(await state())])
    await page.goBack()
    steps.push(['browser back', apart(await state())])
    await page.goForward()
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
    steps.push(['browser forward', over(await state())])
    await seek(page, 1.6)
    const past = await state()
    steps.push(['past the film', past.position === 'fixed' && !past.clear])
    const wrong = steps.filter(([, ok]) => !ok).map(([step]) => step)
    check(`${width}x${height}: the header is right on every step from / to /faq and back`, wrong.length === 0, wrong.join(', '))
    await page.context().close()
  }
}

/** Scrubs down and up at 4x CPU slowdown and times every frame the browser shows. */
async function smooth() {
  const page = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  await page.goto(BASE, { waitUntil: 'networkidle' })
  const client = await page.context().newCDPSession(page)
  await client.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  await seek(page, 0.01)
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(1500)
  const run = () => page.evaluate(async () => {
    const hero = document.querySelector('.hero')
    const range = hero.offsetHeight - innerHeight
    const context = document.querySelector('.hero canvas').getContext('2d')
    let draws = 0
    const original = context.drawImage
    context.drawImage = function (...args) { draws += 1; return original.apply(this, args) }
    const long = []
    const observer = new PerformanceObserver((list) => long.push(...list.getEntries().map((entry) => entry.duration)))
    observer.observe({ type: 'longtask' })
    const gaps = []
    for (const down of [true, false, true, false]) {
      const from = await new Promise(requestAnimationFrame)
      let before = from
      for (;;) {
        const now = await new Promise(requestAnimationFrame)
        if (before !== from) gaps.push(now - before)
        before = now
        const t = Math.min(1, (now - from) / 1500)
        window.scrollTo({ top: (down ? t : 1 - t) * range, behavior: 'instant' })
        if (t === 1) break
      }
    }
    observer.disconnect()
    context.drawImage = original
    gaps.sort((a, b) => a - b)
    const at = (share) => gaps[Math.floor((gaps.length - 1) * share)]
    return { shown: gaps.length, median: at(0.5), p95: at(0.95), worst: at(1), late: gaps.filter((gap) => gap > 34).length, long: long.length, draws }
  })
  const result = await run()
  const { shown, median, p95, worst, late, long, draws } = result
  check('4x slower CPU, 390x844, twice down and up: smooth', p95 < 34 && late / shown < 0.02 && draws > 120,
    `${(1000 / median).toFixed(0)} fps median, 95% within ${p95.toFixed(1)} ms, worst ${worst.toFixed(1)} ms, ${late} of ${shown} late, ${long} long tasks, ${draws} film frames drawn`)
  await page.context().close()
}

try {
  if (!only || only === 'header') await header()
  if (!only) {
    for (let i = 0; i < SCREENS.length; i += 4) await Promise.all(SCREENS.slice(i, i + 4).map(look))
    await weigh('phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })
    await weigh('desktop', { viewport: { width: 1440, height: 900 } })

    const still = await open({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
    const asked = []
    still.on('request', (request) => request.url().includes('/hero/') && asked.push(request.url()))
    await still.goto(BASE, { waitUntil: 'networkidle' })
    await still.mouse.wheel(0, 300)
    await still.waitForTimeout(2000)
    const pinned = await still.evaluate(() => document.querySelector('.hero').offsetHeight > innerHeight)
    check('reduced motion: one still, no pin, no canvas', asked.length === 1 && !pinned && (await still.locator('.hero canvas').count()) === 0, `${asked.length} image`)
    const words = await still.evaluate(() => getComputedStyle(document.querySelector('.hero-words')).opacity)
    check('reduced motion: the words are there', words === '1', `opacity ${words}`)
    if (process.env.SHOTS) {
      await still.evaluate(() => scrollTo(0, 0))
      await still.waitForTimeout(500)
      await still.screenshot({ path: `${process.env.SHOTS}/hero-390x844-still.png` })
    }

    const plain = await open({ viewport: { width: 390, height: 844 } }, false)
    await plain.goto(BASE)
    check('without JavaScript the words, buttons and picture are there',
      (await plain.locator('.hero h1').isVisible()) && (await plain.locator('.hero-actions a').count()) === 2 && (await plain.locator('.hero img').isVisible()))

    const image = await fetch(asked[0])
    check('a frame is kept for good by the browser', image.headers.get('cache-control') === 'public, max-age=31536000, immutable', image.headers.get('cache-control'))

    const broken = await open({ viewport: { width: 390, height: 844 } })
    await broken.route('**/hero/*.avif', (route, request) => (request.resourceType() === 'fetch' ? route.abort() : route.continue()))
    await broken.goto(BASE, { waitUntil: 'networkidle' })
    await seek(broken, 0.5)
    check('frames that never arrive: the poster stays', (await broken.evaluate(() => getComputedStyle(document.querySelector('.hero canvas')).opacity)) === '0')
  }
  if (!only || only === 'smooth') await smooth()
} catch (error) {
  console.error(error)
  failures.push(String(error))
} finally {
  await browser.close()
}
console.log(failures.length ? `\n${failures.length} failed` : '\nThe film holds up.')
process.exitCode = failures.length ? 1 : 0
