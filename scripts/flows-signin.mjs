/**
 * Sign-in as a customer sees it: the phone and its code, the account page, a
 * number that is already taken, Google out of reach, and Google switched off.
 *
 * Google itself is stood in for by the test, so nothing leaves the machine.
 * Uses the `test` schema only; started by scripts/test-all.mjs.
 */
import { createHmac, randomBytes } from 'node:crypto'
import { chromium } from 'playwright'
import { connectTestDb } from './lib/test-db.mjs'

const BASE = process.env.BASE_URL ?? 'http://localhost:3100'
/** The same site with GOOGLE_SIGN_IN=off. */
const WITHOUT_GOOGLE = process.env.DEMO_URL ?? 'http://localhost:3101'
const [NEW, LINKED, OTHER] = ['09000000001', '09000000002', '09000000003']
const db = await connectTestDb()
const q = async (sql, params = []) => (await db.query(sql, params)).rows
const failures = []
const check = (label, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${!ok && detail ? `  — ${detail}` : ''}`)
  if (!ok) failures.push(label)
}
const clear = async () => {
  await q(`delete from "user" where "phoneNumber" = any($1) or email like 'e2e-signin-%'`, [[NEW, LINKED, OTHER]])
  await q(`delete from action_limit where key like 'sms.%'`)
}

const browser = await chromium.launch()
const errors = []
async function open(path, base = BASE, cookies = []) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fa-IR' })
  if (cookies.length) await context.addCookies(cookies)
  const page = await context.newPage()
  page.on('pageerror', (error) => errors.push(String(error)))
  await page.goto(base + path, { waitUntil: 'networkidle' })
  return page
}
async function askForCode(page, phone) {
  await page.getByLabel('شماره موبایل').last().fill(phone)
  await page.getByRole('button', { name: 'فرستادن کد' }).click()
  return (await page.locator('[data-demo-code]').textContent({ timeout: 20_000 })).trim()
}

try {
  await clear()

  const page = await open('/sign-in?next=/account')
  const headings = await page.textContent('main')
  check('SMS comes first, then Google', headings.indexOf('ورود با پیامک') > -1 && headings.indexOf('ورود با پیامک') < headings.indexOf('ورود با گوگل'))
  const [mark, button] = await Promise.all([
    page.locator('main button svg').boundingBox(),
    page.getByRole('button', { name: 'ورود با گوگل' }).boundingBox(),
  ])
  check('the Google mark sits beside its words', Math.abs(mark.y + mark.height / 2 - button.y - button.height / 2) < 3)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/signin.png`, fullPage: true })

  await page.getByLabel('شماره موبایل').fill('09121234567')
  await page.getByRole('button', { name: 'فرستادن کد' }).click()
  await page.getByText('فقط شماره‌های آزمایشی کار می‌کنن').and(page.getByRole('alert')).waitFor({ timeout: 20_000 })
  check('any other number is told politely', true)

  const code = await askForCode(page, '+۹۸۹۰۰۰۰۰۰۰۰۱')
  check('the demo shows a five-digit code', /^[۰-۹]{5}$/.test(code), code)
  const field = page.getByLabel('کد ۵ رقمی')
  check('the phone can fill the code in by itself', (await field.getAttribute('autocomplete')) === 'one-time-code' && (await field.getAttribute('inputmode')) === 'numeric')
  check('a new code has to wait', await page.getByRole('button', { name: /ارسال دوباره، .+ ثانیه دیگه/ }).isDisabled())
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/code.png`, fullPage: true })
  await field.fill('00000')
  await page.getByRole('button', { name: 'ورود', exact: true }).click()
  await page.getByText('کد درست نیست').waitFor({ timeout: 20_000 })
  check('a wrong code is refused in words', true)
  await field.fill(code)
  await page.keyboard.press('Enter')
  await page.waitForURL((url) => url.pathname === '/account', { timeout: 30_000 })
  await page.waitForLoadState('networkidle')
  const account = await page.textContent('body')
  check('signed in, with the number confirmed', account.includes(NEW) && account.includes('تأیید شده'))
  check('the placeholder address is shown nowhere', !(await page.content()).includes('.invalid'))
  await page.getByRole('button', { name: 'باز کردن منو' }).click()
  check('the header knows', await page.locator('header a[href="/account"]').filter({ visible: true }).first().isVisible())
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/account.png`, fullPage: true })

  // A customer who signed in with Google adds a number: first one that is
  // taken, then their own.
  const userId = `e2e_${randomBytes(10).toString('hex')}`
  const token = randomBytes(24).toString('hex')
  await q(`insert into "user" (id, name, email, "emailVerified", role, "createdAt", "updatedAt") values ($1, 'تست', $2, true, 'user', now(), now())`, [userId, `e2e-signin-${userId}@lillycho.test`])
  await q(`insert into session (id, token, "userId", "expiresAt", "createdAt", "updatedAt") values ($1, $2, $1, now() + interval '1 hour', now(), now())`, [userId, token])
  const signature = createHmac('sha256', process.env.BETTER_AUTH_SECRET).update(token).digest('base64')
  await q(`delete from action_limit where key like 'sms.%'`)
  const linking = await open('/account', BASE, [{ name: 'better-auth.session_token', value: encodeURIComponent(`${token}.${signature}`), url: BASE }])
  await linking.getByRole('button', { name: 'اضافه کردن شماره' }).click()
  await linking.getByLabel('کد ۵ رقمی').fill(await askForCode(linking, NEW)).catch(() => {})
  await linking.getByRole('button', { name: 'تأیید شماره' }).click()
  await linking.getByText('مال یه حساب دیگه‌ست').waitFor({ timeout: 20_000 })
  check('a number of another account: explained, and stopped', true)
  await linking.getByRole('button', { name: 'عوض کردن شماره' }).click()
  await linking.getByLabel('کد ۵ رقمی').fill(await askForCode(linking, LINKED))
  await linking.getByRole('button', { name: 'تأیید شماره' }).click()
  await linking.getByText('تأیید شده').waitFor({ timeout: 20_000 })
  check('a free number is added', (await q(`select id from "user" where "phoneNumber" = $1`, [LINKED]))[0]?.id === userId)

  // Google cannot be reached from this network.
  const blocked = await open('/sign-in')
  await blocked.route('https://accounts.google.com/**', (route) => route.abort())
  await blocked.getByRole('button', { name: 'ورود با گوگل' }).click()
  await blocked.getByText('گوگل جواب نداد').waitFor({ timeout: 15_000 })
  check('Google blocked: still here, SMS suggested', blocked.url().includes('/sign-in') && (await blocked.textContent('main')).includes('با پیامک وارد شو'))

  const silent = await open('/sign-in')
  await silent.route('https://accounts.google.com/**', () => {})
  const from = Date.now()
  await silent.getByRole('button', { name: 'ورود با گوگل' }).click()
  await silent.getByText('گوگل جواب نداد').waitFor({ timeout: 15_000 })
  check('Google silent: given up after five seconds', Date.now() - from < 9000, `${Date.now() - from} ms`)

  // And when it answers, the visitor goes there.
  const open_ = await open('/sign-in')
  await open_.route('https://accounts.google.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: 'google' }))
  await open_.getByRole('button', { name: 'ورود با گوگل' }).click()
  await open_.waitForURL(/accounts\.google\.com\/o\/oauth2/, { timeout: 20_000 })
  check('Google answers: on the way there, back to our callback', decodeURIComponent(open_.url()).includes('/api/auth/callback/google'))

  const back = await open('/sign-in?error=access_denied')
  check('coming back without permission is explained', (await back.textContent('main')).includes('ورود با گوگل کامل نشد'))

  const off = await open('/sign-in', WITHOUT_GOOGLE)
  const offText = await off.textContent('main')
  check('Google switched off: no button, SMS still there', !offText.includes('گوگل') && offText.includes('ورود با پیامک'))
  check('no page errors', errors.length === 0, errors.join(' | '))
} catch (error) {
  console.error(error)
  failures.push(String(error))
} finally {
  await browser.close()
  await clear()
  await db.end()
}
console.log(failures.length ? `\n${failures.length} failed` : '\nBoth ways in work.')
process.exitCode = failures.length ? 1 : 0
