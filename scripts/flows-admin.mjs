/**
 * Running the shop from a phone, in a real browser at 390px: making, copying,
 * hiding, sorting and deleting products, models, photos and categories, the
 * order list, and a bank transfer whose receipt is refused, sent again and
 * approved. Nothing that was ordered may disappear.
 *
 *   node scripts/flows-admin.mjs
 *
 * Removes what it made, and only that.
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

const RUN = randomBytes(3).toString('hex')
const SLUG = `e2e-${RUN}`
const NAME = `شکلات آزمون ${RUN}`
const CATEGORY = `دسته‌ی آزمون ${RUN}`
const BUYER = `خریدار آزمون ${RUN}`
const PHONE = `0900${String(parseInt(RUN, 16) % 1e7).padStart(7, '0')}`
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

const id = `e2e_a_${randomBytes(6).toString('hex')}`
const token = randomBytes(24).toString('hex')
const cookie = encodeURIComponent(`${token}.${createHmac('sha256', process.env.BETTER_AUTH_SECRET).update(token).digest('base64')}`)

const browser = await chromium.launch()
const phone = async (signedIn) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'fa-IR' })
  if (signedIn) await context.addCookies([{ name: 'better-auth.session_token', value: cookie, url: BASE }])
  const page = await context.newPage()
  page.setDefaultTimeout(15_000)
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) consoleErrors.push(`${page.url()}: ${message.text().slice(0, 160)}`)
  })
  // With the address of what failed. Photos uploaded in a test land in public/
  // after the server listed it, so that server alone cannot send them.
  page.on('response', (response) => {
    if (response.status() >= 400 && !/uploads(%2F|\/)/i.test(response.url())) consoleErrors.push(`${response.status()} ${response.url()}`)
  })
  return page
}
const consoleErrors = []

/** Waits for the database to say so: the click only says that it was asked. */
async function until(label, sql, params, right) {
  let rows
  for (let i = 0; i < 40; i++) {
    rows = await q(sql, params)
    if (right(rows)) return check(label, true)
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  check(label, false, JSON.stringify(rows).slice(0, 200))
}
const PRODUCT = `select p.*, c."nameFa" as category from product p join category c on c.id = p."categoryId" where p.slug = $1`
const VARIANTS = `select v.* from product_variant v join product p on p.id = v."productId" where p.slug = $1 order by v."sortOrder", v.id`
const PHOTOS = `select i.id from product_image i join product p on p.id = i."productId" where p.slug = $1 order by i."sortOrder", i.id`
const html = async (path) => (await fetch(BASE + path)).text()

try {
  await q(`insert into "user"(id,name,email,"emailVerified",role,"createdAt","updatedAt") values($1,'تست',$1 || '@lillycho.test',true,'admin',now(),now())`, [id])
  await q(`insert into session(id,token,"userId","expiresAt","createdAt","updatedAt") values($1,$2,$1,now()+interval '1 hour',now(),now())`, [id, token])
  const page = await phone(true)
  const open = (path) => page.goto(BASE + path, { waitUntil: 'networkidle' })
  const button = (name) => page.getByRole('button', { name, exact: true })

  // --- The menu --------------------------------------------------------------
  await open('/admin')
  const bar = page.getByRole('navigation', { name: 'بخش‌های پنل، موبایل' })
  const box = await bar.boundingBox()
  check('the menu is at the bottom of the phone', Math.abs(box.y + box.height - 844) < 2)
  await bar.getByRole('button', { name: 'بیشتر' }).click()
  await bar.getByRole('link', { name: 'دسته‌ها' }).click()
  await page.waitForURL('**/admin/categories')

  // --- A category and a product in it ----------------------------------------
  const create = page.locator('form', { has: button('ساختن دسته') })
  await create.getByLabel('اسم دسته').fill(CATEGORY)
  await button('ساختن دسته').click()
  await until('a category is made', `select slug from category where "nameFa" = $1`, [CATEGORY], (rows) => rows.length === 1)
  const [category] = await q(`select id, slug from category where "nameFa" = $1`, [CATEGORY])

  await open('/admin/products/new')
  await page.getByLabel('اسم محصول').fill(NAME)
  await page.getByLabel('دسته').selectOption(category.id)
  await page.getByLabel('قیمت (تومان)').fill('۱۲۰۰۰۰')
  await page.getByLabel('موجودی').fill('۵')
  await page.getByLabel(/^آدرس انگلیسی/).fill('Bad Address!')
  await button('ساختن محصول').click()
  await page.getByRole('main').getByRole('alert').or(page.locator('form [role=alert]')).first().waitFor()
  check('a refused form keeps what was typed', (await page.getByLabel('اسم محصول').inputValue()) === NAME && (await page.getByLabel('دسته').inputValue()) === category.id)
  await page.getByLabel(/^آدرس انگلیسی/).fill(SLUG)
  await button('ساختن محصول').click()
  await page.waitForURL(`**/admin/products/${SLUG}`)
  check('a new product is hidden', !(await q(PRODUCT, [SLUG]))[0].isActive && !(await html('/products')).includes(NAME))
  check('and its empty category is not in the menu', !(await html('/products')).includes(`/category/${category.slug}`))

  await open(`/admin/products?category=${category.slug}`)
  await button(`نمایش ${NAME}`).click()
  await until('it is shown with one tap', PRODUCT, [SLUG], ([row]) => row.isActive)
  await page.waitForTimeout(800)
  const shop = await html('/products')
  check('the shop has the product and its category at once', shop.includes(NAME) && shop.includes(`/category/${category.slug}`))
  check('the category has its own page', (await html(`/category/${category.slug}`)).includes(NAME))

  // --- Its models ------------------------------------------------------------
  await open(`/admin/products/${SLUG}`)
  await page.locator('summary', { hasText: 'انتخاب‌های مشتری' }).click()
  await page.getByLabel('انتخاب تازه').fill('سایز')
  await page.getByLabel('مدل‌های فعلی کدومن؟').fill('کوچک')
  await button('اضافه کردن انتخاب').click()
  await until('an option is added', VARIANTS, [SLUG], ([row]) => row.options['سایز'] === 'کوچک')
  await page.getByRole('button', { name: 'کپی کوچک' }).click()
  const fresh = page.locator('form', { has: button('اضافه کردن مدل') })
  await fresh.getByLabel('سایز').fill('بزرگ')
  await fresh.getByLabel('موجودی').fill('2')
  await button('اضافه کردن مدل').click()
  await until('a model is copied with another size', VARIANTS, [SLUG], (rows) => rows.length === 2 && rows[1].options['سایز'] === 'بزرگ' && rows[1].priceToman === 120000)
  await page.getByRole('button', { name: 'جلو بردن بزرگ' }).click()
  await until('models can be sorted', VARIANTS, [SLUG], (rows) => rows[0].options['سایز'] === 'بزرگ')
  await page.getByRole('button', { name: 'تغییر اسم بزرگ' }).click()
  await page.locator('form', { has: button('ذخیره‌ی اسم') }).getByLabel('سایز').first().fill('خیلی بزرگ')
  await button('ذخیره‌ی اسم').first().click()
  await until('and renamed', VARIANTS, [SLUG], (rows) => rows[0].options['سایز'] === 'خیلی بزرگ')

  // --- Its facts, category and photos ----------------------------------------
  await open(`/admin/products/${SLUG}`)
  await page.locator('#categoryId').selectOption({ label: 'شکلات‌ها' }).catch(() => page.locator('#categoryId').selectOption({ index: 0 }))
  const [{ slug: movedTo }] = await q(`select slug from category where id = $1`, [await page.locator('#categoryId').inputValue()])
  await page.locator('#categoryId').selectOption(category.id)
  check('another category can be chosen', movedTo !== category.slug, movedTo)
  for (const file of ['crystal-mango', 'crystal-lemon']) {
    const had = (await q(PHOTOS, [SLUG])).length
    await page.getByLabel('افزودن عکس').setInputFiles(`public/products/${file}/01.webp`)
    await page.getByText(/بریده شده|همون‌طور که هست/).waitFor()
    await button('آپلود').click()
    await until(`photo ${had + 1} is uploaded`, PHOTOS, [SLUG], (rows) => rows.length === had + 1)
    await open(`/admin/products/${SLUG}`)
  }
  const photos = (await q(PHOTOS, [SLUG])).map((row) => row.id)
  await page.getByRole('button', { name: 'جلو بردن عکس ۲' }).click()
  await until('the second photo becomes the first', PHOTOS, [SLUG], (rows) => rows[0].id === photos[1] && rows[1].id === photos[0])

  // --- A copy, sorting and deleting ------------------------------------------
  await button('ساختن یه کپی').click()
  await page.waitForURL((url) => /\/admin\/products\/p-/.test(url.pathname))
  const copy = new URL(page.url()).pathname.split('/').at(-1)
  check('a copy is hidden and has no stock', !(await q(PRODUCT, [copy]))[0].isActive && (await q(VARIANTS, [copy])).every((row) => row.stock === 0))
  await open(`/admin/products?category=${category.slug}`)
  await page.getByRole('button', { name: `بردن ${NAME} (کپی) به اول فهرست` }).click()
  await until('products can be sorted', `select slug from product where "categoryId" = $1 order by "sortOrder", id`, [category.id], (rows) => rows[0].slug === copy)
  await open(`/admin/products/${copy}`)
  await button(`حذف ${NAME} (کپی)`).click()
  await button('بله، حذف کن').click()
  await until('a product nobody ordered is deleted', PRODUCT, [copy], (rows) => rows.length === 0)

  // --- Somebody buys it, by bank transfer -------------------------------------
  const buyer = await phone(false)
  await buyer.goto(`${BASE}/product/${SLUG}`, { waitUntil: 'networkidle' })
  await buyer.getByRole('button', { name: 'افزودن به سبد', exact: true }).click()
  await buyer.getByRole('link', { name: 'ادامه‌ی سفارش' }).click()
  await buyer.waitForURL('**/checkout')
  await buyer.getByLabel(/^نام و/).fill(BUYER)
  await buyer.getByLabel(/^شماره تماس/).fill(PHONE)
  await buyer.getByLabel(/^استان/).selectOption('تهران')
  await buyer.getByLabel(/^شهر/).selectOption('تهران')
  await buyer.getByLabel(/^نشانی/).fill('خیابان آزمون، پلاک ۱')
  await buyer.getByRole('button', { name: 'ثبت سفارش' }).click()
  await buyer.waitForURL(/order\/LC-/)
  const number = buyer.url().match(/LC-[A-Z0-9]+/)[0]
  const STATUS = `select status from "order" where "orderNumber" = $1`
  const PAYMENTS = `select p.* from payment p join "order" o on o.id = p."orderId" where o."orderNumber" = $1 order by p."createdAt"`
  const send = async (name) => {
    await buyer.locator('#receipt').setInputFiles({ name, mimeType: 'image/png', buffer: PNG })
    await buyer.getByRole('button', { name: 'ارسال رسید' }).click()
  }
  await send('first.png')
  await until('the first receipt arrives', STATUS, [number], ([row]) => row.status === 'PAYMENT_REVIEW')

  // --- Refused, sent again, approved ------------------------------------------
  await open('/admin')
  check('the menu says that a receipt is waiting', /[۱-۹]/.test(await bar.getByRole('link', { name: /سفارش‌ها/ }).textContent()))
  await open('/admin/orders?status=PAYMENT_REVIEW')
  await page.getByRole('link', { name: new RegExp(number) }).click()
  await page.waitForURL(`**/admin/orders/${number}`)
  const picture = page.getByAltText('عکس رسید')
  await picture.waitFor()
  check('the receipt itself is on the page', await picture.evaluate(async (img) => (await img.decode().catch(() => {}), img.naturalWidth > 0)))
  check('a stranger cannot open it', (await fetch(BASE + (await picture.getAttribute('src')))).status >= 400)
  await button('رد کردن').click()
  await button('رد کن').click()
  await page.waitForTimeout(500)
  check('refusing needs a reason', (await q(STATUS, [number]))[0].status === 'PAYMENT_REVIEW')
  const REASON = 'مبلغ رسید با سفارش نمی‌خونه'
  await page.getByLabel('دلیل رد کردن').fill(REASON)
  await button('رد کن').click()
  await until('the receipt is refused', PAYMENTS, [number], ([row]) => row.status === 'REJECTED' && row.rejectionReason === REASON)
  await buyer.reload({ waitUntil: 'networkidle' })
  check('the buyer reads why', (await buyer.textContent('main')).includes(REASON))

  await send('second.png')
  await until('the buyer sends another one', PAYMENTS, [number], (rows) => rows.length === 2 && rows[1].status === 'AWAITING_REVIEW' && rows[0].status === 'REJECTED')
  await open(`/admin/orders/${number}`)
  check('the refused one can still be seen', (await page.textContent('main')).includes('رسیدهای قبلی که رد شدن'))
  await button('تأیید پرداخت').click()
  await until('approving the second one pays the order', STATUS, [number], ([row]) => row.status === 'PAID')
  const paid = await q(PAYMENTS, [number])
  check('one approved, one refused, and who did it', paid[0].status === 'REJECTED' && paid[1].status === 'APPROVED' && paid.every((row) => row.reviewedById === id))
  await buyer.reload({ waitUntil: 'networkidle' })
  check('the buyer sees it is paid', !(await buyer.textContent('main')).includes(REASON) && (await buyer.locator('#receipt').count()) === 0)

  // --- The order list -----------------------------------------------------------
  await open('/admin/orders')
  await page.getByLabel('جستجوی سفارش').fill(PHONE)
  await button('نشون بده').click()
  await page.waitForURL(/q=/)
  check('an order is found by its phone number', (await page.getByRole('link', { name: new RegExp(number) }).count()) === 1)
  await page.getByLabel('وضعیت سفارش').selectOption('SHIPPED')
  await button('نشون بده').click()
  await page.waitForURL(/status=SHIPPED/)
  check('and the filters work together', (await page.getByText('سفارشی با این مشخصات نیست').count()) === 1)
  await q(
    `insert into "order"(id,"orderNumber",status,"customerName","customerPhone","subtotalToman","totalToman","accessToken","createdAt","updatedAt")
     select $1 || n, 'LC-' || upper($2) || n, 'DELIVERED', $3, $4, 1000, 1000, $1 || n, now() - n * interval '1 minute', now() from generate_series(10, 34) n`,
    [`e2e_o_${RUN}_`, RUN, BUYER, PHONE],
  )
  await open(`/admin/orders?q=${PHONE}`)
  const listed = () => page.locator('main a[href^="/admin/orders/LC-"], a[href^="/admin/orders/LC-"]').count()
  const firstPage = await listed()
  await page.getByRole('link', { name: 'قدیمی‌ترها' }).click()
  await page.waitForURL(/page=2/)
  check('a long list has pages', firstPage === 20 && (await listed()) === 6, `${firstPage} + ${await listed()}`)

  // --- What was ordered is hidden, not deleted ------------------------------------
  await open(`/admin/products/${SLUG}`)
  await button(`حذف ${NAME}`).click()
  await button('بله، حذف کن').click()
  await until('an ordered product is only hidden', PRODUCT, [SLUG], ([row]) => row && !row.isActive)
  await open('/admin/categories')
  await button(`حذف ${CATEGORY}`).click()
  await button('بله، حذف کن').click()
  await until('and so is its category', `select "isActive" from category where id = $1`, [category.id], ([row]) => row && !row.isActive)
  await page.waitForTimeout(800)
  check('both are gone from the shop', !(await html('/products')).includes(NAME) && (await fetch(`${BASE}/category/${category.slug}`)).status === 404 && (await fetch(`${BASE}/product/${SLUG}`)).status === 404)
  await open(`/admin/orders/${number}`)
  check('the order still says what was bought', (await page.textContent('body')).includes(NAME))

  check('no errors on any of these pages', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '))
} catch (error) {
  console.error(error)
  failures.push(String(error?.message ?? error))
} finally {
  await q(`delete from message where "orderId" in (select id from "order" where "customerPhone" = $1)`, [PHONE])
  await q(`delete from "order" where "customerPhone" = $1`, [PHONE])
  await q(`delete from cart where id in (select i."cartId" from cart_item i join product_variant v on v.id = i."variantId" join product p on p.id = v."productId" where p."nameFa" like $1)`, [`${NAME}%`])
  await q(`delete from product where "nameFa" like $1`, [`${NAME}%`])
  await q(`delete from category where "nameFa" = $1`, [CATEGORY])
  await q(`delete from "user" where id = $1`, [id])
  await browser.close()
  await db.end()
}
console.log(failures.length ? `\n${failures.length} failures` : '\nThe panel works from a phone.')
if (failures.length) process.exitCode = 1
