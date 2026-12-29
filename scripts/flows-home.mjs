/**
 * What staff decide about the home page and about photos, in a real browser:
 * the best sellers, a gift per occasion, and the photo of a product, prepared
 * for its tile or as it was taken.
 *
 *   node scripts/flows-home.mjs
 *
 * Puts everything back at the end.
 */
import { createHmac, randomBytes } from 'node:crypto'
import { chromium } from 'playwright'
import { connectTestDb } from './lib/test-db.mjs'

const BASE = process.env.BASE_URL ?? 'http://localhost:3100'
const db = await connectTestDb()
const q = async (sql, params = []) => (await db.query(sql, params)).rows
const failures = []
const check = (label, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `  — ${detail}` : ''}`)
  if (!ok) failures.push(label)
}

const id = `e2e_h_${randomBytes(6).toString('hex')}`
const token = randomBytes(24).toString('hex')
const cookie = encodeURIComponent(`${token}.${createHmac('sha256', process.env.BETTER_AUTH_SECRET).update(token).digest('base64')}`)
const ranks = () => q(`select id, slug, "nameFa", "bestSellerRank" as rank from product where "bestSellerRank" is not null order by rank`)
const SLUG = 'four-nut-chocolate'
const OCCASION = `مناسبت ${id.slice(-6)}`

const browser = await chromium.launch()
const before = await ranks()
let photos
try {
  await q(`insert into "user"(id,name,email,"emailVerified",role,"createdAt","updatedAt") values($1,'تست',$1 || '@lillycho.test',true,'admin',now(),now())`, [id])
  await q(`insert into session(id,token,"userId","expiresAt","createdAt","updatedAt") values($1,$2,$1,now()+interval '1 hour',now(),now())`, [id, token])
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'fa-IR' })
  await context.addCookies([{ name: 'better-auth.session_token', value: cookie, url: BASE }])
  const page = await context.newPage()
  const settle = () => page.waitForTimeout(1800)
  const home = async () => (await fetch(BASE)).text()
  /** Until a save has gone through, however busy the computer is. Says how long it took. */
  const saved = async (done) => {
    const from = Date.now()
    while (!(await done()) && Date.now() - from < 15_000) await page.waitForTimeout(50)
    return `saved after ${Date.now() - from} ms`
  }
  /** The home page has to follow a save within five seconds, also when it was being rendered. */
  const follows = async (right) => {
    const from = Date.now()
    while (Date.now() - from < 5000) if (right(await home())) return true
    return false
  }

  // --- The chosen products and their heading ---------------------------------
  const shownHeading = async () => (await home()).match(/id="best-heading"[^>]*>([^<]*)</)?.[1]
  check('the list is not called best sellers by default', (await shownHeading()) === 'پیشنهادهای لی‌لی‌چو', await shownHeading())
  await page.goto(`${BASE}/admin/home`, { waitUntil: 'networkidle' })
  const rename = async (heading) => {
    await page.getByLabel('عنوان این بخش توی سایت').fill(heading)
    await page.getByRole('button', { name: 'ذخیره‌ی عنوان' }).click()
    await saved(async () => (await q(`select value from setting where key = 'home.list_heading'`))[0]?.value === heading)
    return follows((html) => html.match(/id="best-heading"[^>]*>([^<]*)</)?.[1] === heading)
  }
  check('staff can change the heading', await rename('پرفروش‌ها'), await shownHeading())
  const [product] = await q(`select id, "nameFa" from product where slug = $1`, [SLUG])
  await page.getByLabel('اضافه کردن به فهرست').selectOption(product.id)
  await page.getByRole('button', { name: 'اضافه کن' }).first().click()
  const added = await saved(async () => (await ranks()).at(-1)?.slug === SLUG)
  check('a product is added last', (await ranks()).at(-1)?.slug === SLUG, added)
  await page.getByRole('button', { name: `بالا بردن ${product.nameFa}` }).click()
  const movedUp = await saved(async () => (await ranks()).at(-2)?.slug === SLUG)
  check('and moves up', (await ranks()).at(-2)?.slug === SLUG, movedUp)
  const bestOf = (html) => html.slice(html.indexOf('id="best"'), html.indexOf('id="gifts"'))
  check('the home page follows at once', await follows((html) => bestOf(html).includes(`/product/${SLUG}`)))
  await page.getByRole('button', { name: `برداشتن ${product.nameFa}` }).click()
  const list = before.map((row) => row.slug).join()
  const listNow = async () => (await ranks()).map((row) => row.slug).join()
  const removed = await saved(async () => (await listNow()) === list)
  check('and is taken out again', (await listNow()) === list, removed)
  check('from the home page too', await follows((html) => !bestOf(html).includes(`/product/${SLUG}`)))

  check('the heading can be put back', await rename('پیشنهادهای لی‌لی‌چو'), await shownHeading())

  // --- Occasions -------------------------------------------------------------
  const blank = page.locator('form').last()
  await blank.getByLabel('مناسبت').fill(OCCASION)
  await blank.getByLabel('هدیه').selectOption(product.id)
  await blank.getByRole('button', { name: 'اضافه کن' }).click()
  await saved(async () => (await q(`select 1 from occasion where "nameFa" = $1`, [OCCASION])).length === 1)
  check('an occasion is added and shown', await follows((html) => html.includes(OCCASION)))
  const [occasion] = await q(`select id from occasion where "nameFa" = $1`, [OCCASION])
  const form = page.locator('form', { has: page.locator(`input[name="id"][value="${occasion?.id}"]`) })
  await form.getByRole('button', { name: 'حذف' }).click()
  await saved(async () => (await q(`select 1 from occasion where "nameFa" = $1`, [OCCASION])).length === 0)
  check('and deleted', await follows((html) => !html.includes(OCCASION)))

  // --- Photos ----------------------------------------------------------------
  const images = () => q(`select id, url, "tileUrl", "useOriginal" from product_image where "productId" = $1 order by "sortOrder", id`, [product.id])
  const first = await images()
  photos = first.map((image) => image.id)
  const upload = async (file, choose) => {
    await page.goto(`${BASE}/admin/products/${SLUG}`, { waitUntil: 'networkidle' })
    await page.getByLabel('افزودن عکس').setInputFiles(file)
    await page.getByText(/بریده شده|همون‌طور که هست/).waitFor({ timeout: 15_000 })
    const choices = await page.getByRole('radio', { name: /^(آماده‌شده|عکس اصلی)$/ }).count()
    if (choose) await page.getByRole('radio', { name: choose }).check()
    await page.getByRole('button', { name: 'آپلود' }).click()
    await page.waitForTimeout(3500)
    const known = new Set(first.map((image) => image.id))
    const added = (await images()).filter((image) => !known.has(image.id))
    first.push(...added)
    return { choices, added: added[0] }
  }
  const plain = await upload('public/products/crystal-mango/01.webp')
  check('a photo on light paper is shown both ways, and kept prepared', plain.choices === 2 && plain.added?.tileUrl && !plain.added.useOriginal)
  const asTaken = await upload('public/products/crystal-lemon/01.webp', 'عکس اصلی')
  check('the original can be chosen instead', asTaken.choices === 2 && asTaken.added?.tileUrl && asTaken.added.useOriginal)
  const poster = await upload('public/products/edible-crystal-course/01.webp')
  check('a poster stays as it is', poster.choices === 1 && poster.added && !poster.added.tileUrl)
  await page.goto(`${BASE}/admin/products/${SLUG}`, { waitUntil: 'networkidle' })
  await page.locator('li', { has: page.locator(`input[value="${asTaken.added.id}"]`) }).getByRole('button', { name: 'نمایش عکس آماده‌شده' }).click()
  await settle()
  check('and the choice can change later', (await images()).find((image) => image.id === asTaken.added.id)?.useOriginal === false)
  for (const { added } of [plain, asTaken, poster]) {
    await page.locator('li', { has: page.locator(`input[value="${added.id}"]`) }).getByRole('button', { name: 'حذف' }).click()
    await settle()
  }
  check('the added photos are gone again', (await images()).length === first.length - 3)
} catch (error) {
  console.error(error)
  failures.push(String(error?.message ?? error))
} finally {
  await q(`update product set "bestSellerRank" = null where slug = $1`, [SLUG])
  for (const { id: product, rank } of before) await q(`update product set "bestSellerRank" = $2 where id = $1`, [product, rank])
  if (photos) await q(`delete from product_image where "productId" = (select id from product where slug = $1) and not (id = any($2))`, [SLUG, photos])
  await q(`delete from setting where key = 'home.list_heading'`)
  await q(`delete from occasion where "nameFa" = $1`, [OCCASION])
  await q(`delete from "user" where id = $1`, [id])
  await browser.close()
  await db.end()
}
console.log(failures.length ? `\n${failures.length} failures` : '\nStaff can run the home page.')
if (failures.length) process.exitCode = 1
