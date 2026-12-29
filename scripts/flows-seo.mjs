/**
 * What search engines and old links get, from a server built as the real shop
 * (APP_ENV=production, REAL_URL), and that the demo still asks them to stay
 * away. Started by scripts/test-all.mjs; reads the `test` schema only.
 */
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { connectTestDb } from './lib/test-db.mjs'

const BASE = process.env.REAL_URL ?? 'http://localhost:3102'
const DEMO = process.env.BASE_URL ?? 'http://localhost:3100'
const db = await connectTestDb()
const failures = []
const check = (label, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${!ok && detail ? `  — ${detail}` : ''}`)
  if (!ok) failures.push(label)
}
const get = (path, init) => fetch(path.startsWith('http') ? path : BASE + path, init)
const text = async (path) => (await get(path)).text()
const list = (items) => items.slice(0, 5).join(' | ')
/** Several at a time: enough to be quick, few enough for one small server. */
async function each(items, task, width = 6) {
  const results = []
  const queue = items.map((item, i) => [item, i])
  await Promise.all(Array.from({ length: width }, async () => {
    for (let next; (next = queue.shift()); ) results[next[1]] = await task(next[0])
  }))
  return results
}

const browser = await chromium.launch()
try {
  const { rows: products } = await db.query(
    `select p.slug, p."sourceSlug" as old, p."isDigital" as digital, p."minQuantity" as min, v.price, v.dearest, v.stock, v.models,
       exists(select 1 from product_image i where i."productId" = p.id) as photo
     from product p join category c on c.id = p."categoryId"
     join (select "productId", min("priceToman")::int price, max("priceToman")::int dearest, sum(stock)::int stock, count(*)::int models
           from product_variant where "isActive" group by 1) v on v."productId" = p.id
     where p."isActive" and c."isActive"`,
  )

  // ── Robots, sitemap, and every page in it ────────────────────────────────
  const robots = await text('/robots.txt')
  check('robots.txt lets search engines in and names the sitemap', robots.includes(`Sitemap: ${BASE}/sitemap.xml`) && !/^Disallow: \/$/m.test(robots), robots)
  check('and keeps them out of the panel, accounts and orders', ['/admin', '/account', '/api/', '/checkout', '/cart', '/order/'].every((path) => robots.includes(`Disallow: ${path}`)))
  check('no page of the real shop says noindex by header', !(await get('/')).headers.get('x-robots-tag'))

  const sitemap = await text('/sitemap.xml')
  const addresses = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1])
  const goods = products.filter((product) => !product.digital)
  check('the sitemap has every product once', goods.every(({ slug }) => addresses.filter((url) => url === `${BASE}/product/${slug}`).length === 1), `${addresses.length} addresses`)

  const page = await browser.newPage()
  const pages = await each(addresses, async (url) => {
    const response = await get(url, { redirect: 'manual' })
    return { url, status: response.status, html: await response.text() }
  })
  const seen = await page.evaluate((all) => all.map(({ url, status, html }) => {
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const meta = (key) => doc.querySelector(`meta[name="${key}"], meta[property="${key}"]`)?.getAttribute('content') ?? ''
    const data = [...doc.querySelectorAll('script[type="application/ld+json"]')].flatMap((node) => JSON.parse(node.textContent)['@graph'])
    doc.querySelectorAll('script, style').forEach((node) => node.remove())
    return {
      url, status, data,
      title: doc.title, description: meta('description'), robots: meta('robots'), image: meta('og:image'), shareTitle: meta('og:title'),
      canonical: doc.querySelectorAll('link[rel=canonical]').length === 1 ? doc.querySelector('link[rel=canonical]').getAttribute('href') : '',
      headings: doc.querySelectorAll('h1').length,
      text: doc.body.textContent.replace(/\s+/g, ' '),
    }
  }), pages)
  const wrong = (test) => list(seen.filter((entry) => !test(entry)).map((entry) => entry.url.replace(BASE, '')))
  const all = (label, test) => check(label, seen.every(test), wrong(test))
  all('every address in the sitemap answers', (entry) => entry.status === 200)
  all('and names itself as the one address', (entry) => entry.canonical.replace(/\/$/, '') === entry.url.replace(/\/$/, ''))
  all('and may be indexed', (entry) => !entry.robots.includes('noindex'))
  all('and has one main heading', (entry) => entry.headings === 1)
  const unique = (key) => (entry) => seen.filter((other) => other[key] === entry[key]).length === 1
  all('no two pages share a title', (entry) => entry.title && unique('title')(entry))
  all('or a description', (entry) => entry.description && unique('description')(entry))
  all('descriptions are whole sentences of a useful length', (entry) => entry.description.length >= 40 && entry.description.length <= 200 && /[.؟!)]$/.test(entry.description.trim()))
  all('every page has something to share', (entry) => entry.shareTitle && entry.image.startsWith('http'))
  const images = [...new Set(seen.map((entry) => entry.image))]
  const missing = (await each(images, async (url) => ((await get(url, { method: 'HEAD' })).ok ? null : url))).filter(Boolean)
  check('and the picture exists', missing.length === 0, list(missing))

  // ── Structured data says what the page says ──────────────────────────────
  const digits = (value) => value.replace(/[۰-۹]/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)).replace(/[٬,]/g, '')
  const bySlug = (slug) => seen.find((entry) => entry.url === `${BASE}/product/${slug}`)
  const bad = goods.filter(({ slug, price, dearest, stock, min }) => {
    const entry = bySlug(slug)
    const thing = entry?.data.find((item) => item['@type'] === 'Product')
    const offer = thing?.offers
    const available = offer?.availability === 'https://schema.org/InStock'
    return !thing || offer.priceCurrency !== 'IRR' || (offer.price ?? offer.lowPrice) !== price * 10 || (offer.highPrice ?? offer.price) !== dearest * 10 ||
      available !== stock >= min || !entry.text.includes(thing.name) || !digits(entry.text).includes(String(price)) || available === entry.text.includes('فعلاً تموم شده')
  })
  check('every product gives its real price and stock, the same as on the page', bad.length === 0, list(bad.map(({ slug }) => slug)))
  const typed = (path, type) => seen.find((entry) => entry.url === BASE + path)?.data.find((item) => item['@type'] === type)
  const home = seen.find((entry) => entry.url.replace(/\/$/, '') === BASE)
  check('the home page names the organisation and the site', ['Organization', 'WebSite'].every((type) => home.data.some((item) => item['@type'] === type)))
  const questions = typed('/faq', 'FAQPage')?.mainEntity ?? []
  const faqText = seen.find((entry) => entry.url === `${BASE}/faq`).text
  check('the questions in the data are the ones on the page', questions.length > 3 && questions.every((item) => faqText.includes(item.name) && faqText.includes(item.acceptedAnswer.text)))
  check('the course is a course', typed('/course', 'Course')?.offers.price === products.find((product) => product.digital).price * 10)
  all('every page below the home page says where it is, or needs no path', (entry) => !/\/(product|category|guides)\//.test(entry.url) || entry.data.some((item) => item['@type'] === 'BreadcrumbList'))

  // ── Addresses of the previous site ───────────────────────────────────────
  const old = (await readFile(new URL('./lib/old-addresses.txt', import.meta.url), 'utf8')).trim().split('\n')
  const known = {
    '/درباره-ما': '/about', '/تماس-با-ما': '/contact',
    '/category/دوره-های-آنلاین': '/course', '/category/کریستال-ها': '/category/crystals', '/category/شکلات-ها': '/category/chocolates',
    ...Object.fromEntries(products.filter((product) => product.old).map((product) => [`/product/${product.old}`, `/product/${product.slug}`])),
  }
  const moved = await each(old, async (path) => {
    const response = await get(encodeURI(path), { redirect: 'manual' })
    const to = response.headers.get('location') ?? ''
    const target = to ? new URL(to, BASE).pathname : ''
    return { path, status: response.status, target, ends: target ? (await get(target, { redirect: 'manual' })).status : 0 }
  })
  const right = ({ path, status, target, ends }) => ends === 200 && (known[path] ? status === 308 && target === known[path] : status === 307 && target === '/products')
  check(`all ${old.length} old addresses lead to a page that works, for good where it is the same thing`, moved.every(right), list(moved.filter((entry) => !right(entry)).map((entry) => JSON.stringify(entry))))
  console.log(`     ${moved.filter((entry) => entry.status === 308).length} permanent; to the product list for now: ${moved.filter((entry) => entry.status === 307).map((entry) => entry.path).join('، ')}`)
  const lower = await get(encodeURI('/product/خرس-شکلاتی').toLowerCase(), { redirect: 'manual' })
  check('also when a link writes them in small letters', lower.status === 308, String(lower.status))
  check('an address nobody ever had is not found', (await get('/product/no-such-thing')).status === 404 && (await get('/category/no-such-thing')).status === 404)

  // ── The product feed ─────────────────────────────────────────────────────
  const feed = await get('/feed/google.xml')
  const items = await page.evaluate((source) => {
    const doc = new DOMParser().parseFromString(source, 'text/xml')
    if (doc.querySelector('parsererror')) return null
    return [...doc.querySelectorAll('item')].map((item) => Object.fromEntries([...item.children].map((field) => [field.localName, field.textContent])))
  }, await feed.text())
  const listed = goods.filter((product) => product.photo)
  check('the feed is valid XML', feed.headers.get('content-type').includes('xml') && items !== null)
  check('it has every model of every product with a photo', items?.length === listed.reduce((sum, product) => sum + product.models, 0), String(items?.length))
  check('with a title, a page, a photo, a price in rials and its stock', items?.every((item) =>
    item.title && item.description && item.link.startsWith(`${BASE}/product/`) && item.image_link.startsWith('http') && /^[1-9]\d* IRR$/.test(item.price) && /^(in|out_of)_stock$/.test(item.availability)))
  check('and the same prices as the shop', listed.every(({ slug, price }) => Math.min(...items.filter((item) => item.link.endsWith(`/product/${slug}`)).map((item) => parseInt(item.price))) === price * 10))

  // ── Everything else ──────────────────────────────────────────────────────
  const personal = await each(['/cart', '/checkout', '/sign-in', '/admin/login'], async (path) => [path, /<meta name="robots" content="[^"]*noindex/.test(await text(path))])
  check('pages for one person are kept out of search', personal.every(([, ok]) => ok), list(personal.filter(([, ok]) => !ok).map(([path]) => path)))
  const files = await each(['/favicon.ico', '/icon.svg', '/apple-icon.png', '/manifest.webmanifest', '/brand/share.jpg'], async (path) => [path, (await get(path)).status])
  check('the icons, the manifest and the share picture are there', files.every(([, status]) => status === 200), JSON.stringify(files))
  const health = await get('/api/health')
  check('the health address answers and is never kept', health.status === 200 && (await health.json()).ok === true && health.headers.get('cache-control') === 'no-store')
  check('the way back in for a forgotten password is closed', (await get('/admin/recover')).status === 404)

  const demo = await Promise.all(['/', '/sitemap.xml', '/feed/google.xml', '/guides/edible-crystal', '/robots.txt'].map((path) => get(DEMO + path)))
  check('the demo still says noindex on everything', demo.every((response) => (response.headers.get('x-robots-tag') ?? '').includes('noindex')))
  const demoRobots = await demo[4].text()
  check('and lets robots in to read that, without a sitemap', !/Sitemap|Disallow: \//.test(demoRobots), demoRobots)
} catch (error) {
  console.error(error)
  failures.push(String(error))
} finally {
  await browser.close()
  await db.end()
}
console.log(failures.length ? `\n${failures.length} failed` : '\nSearch engines see the shop as it is.')
process.exitCode = failures.length ? 1 : 0
