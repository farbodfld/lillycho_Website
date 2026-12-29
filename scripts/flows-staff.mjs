/**
 * Staff accounts and the two sign-in doors, against a running server.
 *
 *   node scripts/flows-staff.mjs
 *
 * On a database with no staff yet, it walks the real first-run setup on
 * /admin/login (wrong code refused, right code creates the owner). Otherwise it
 * creates a throwaway owner directly. Then, through the panel's own forms: the
 * owner creates an admin, the admin signs in with username + password and
 * cannot manage staff, a password reset signs the admin out everywhere, and
 * removal locks them out. An owner who forgot the password is
 * shown a new one. A Google customer is kept out of /admin, staff are
 * kept out of /account, the header offers sign-up to visitors, and repeated
 * wrong passwords are rate limited.
 *
 * Everything it creates is deleted at the end — including the setup owner, so
 * a fresh database is left fresh.
 */
import { randomBytes, createHmac } from 'node:crypto'
import { connectTestDb } from './lib/test-db.mjs'
import { hashPassword } from 'better-auth/crypto'
import { chromium } from 'playwright'

const BASE = process.env.BASE_URL ?? 'http://localhost:3100'
const SECRET = process.env.BETTER_AUTH_SECRET
const RUN = randomBytes(3).toString('hex')

const db = await connectTestDb()
const q = async (sql, params = []) => (await db.query(sql, params)).rows

const failures = []
const check = (label, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `  — ${detail}` : ''}`)
  if (!ok) failures.push(label)
}

const OWNER = { username: `e2e_owner_${RUN}`, password: `owner-pass-${RUN}-x` }
const ADMIN = { username: `e2e_admin_${RUN}`, password: `admin-pass-${RUN}-x`, next: `admin-new-${RUN}-x` }
const signed = (token) =>
  encodeURIComponent(`${token}.${createHmac('sha256', SECRET).update(token).digest('base64')}`)

const browser = await chromium.launch()
const newPage = async (cookie) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fa-IR' })
  if (cookie) await context.addCookies([{ name: 'better-auth.session_token', value: cookie, url: BASE }])
  return context.newPage()
}
const path = (page) => new URL(page.url()).pathname
const text = async (page) => (await page.textContent('body')) ?? ''

async function login(page, username, password) {
  await page.goto(`${BASE}/admin/login`, { waitUntil: 'networkidle' })
  await page.getByLabel('نام کاربری').fill(username)
  await page.getByLabel('رمز عبور').fill(password)
  await page.getByRole('button', { name: 'ورود به پنل' }).click()
  await page.waitForTimeout(2500)
}

const staffBefore = (await q(`select count(*)::int n from "user" where role in ('owner','admin')`))[0].n
let ranSetup = false

try {
  // --- First run, or a throwaway owner ---------------------------------------

  const owner = await newPage()
  await owner.goto(`${BASE}/admin`, { waitUntil: 'networkidle' })
  check('signed-out /admin goes to the staff login', path(owner) === '/admin/login', owner.url())

  if (staffBefore === 0) {
    check('fresh database offers to create the owner', (await text(owner)).includes('ساخت حساب مدیر'))
    const fill = async (code) => {
      await owner.getByLabel('کد راه‌اندازی').fill(code)
      await owner.getByLabel('اسم شما').fill('مدیر تست')
      await owner.getByLabel('نام کاربری').fill(OWNER.username)
      await owner.getByLabel('رمز عبور').fill(OWNER.password)
      await owner.getByLabel('تکرار رمز').fill(OWNER.password)
      await owner.getByRole('button', { name: 'ساخت حساب مدیر اصلی' }).click()
      await owner.waitForTimeout(3000)
    }
    await fill('wrong-code')
    check('setup refuses a wrong setup code', (await text(owner)).includes('کد راه‌اندازی درست نیست'))
    await fill(process.env.ADMIN_SETUP_CODE ?? '')
    ranSetup = true
    check('setup creates the owner and signs them in', path(owner) === '/admin', owner.url())
    const [row] = await q(`select role from "user" where username = $1`, [OWNER.username])
    check('the setup account is an owner', row?.role === 'owner')

    const again = await newPage()
    await again.goto(`${BASE}/admin/login`, { waitUntil: 'networkidle' })
    check('setup is gone once an owner exists', (await text(again)).includes('ورود به پنل مدیریت'))
    await again.context().close()
  } else {
    const id = `e2e_${randomBytes(8).toString('hex')}`
    await q(
      `insert into "user"(id,name,email,"emailVerified",role,username,"displayUsername","createdAt","updatedAt")
       values($1,'مدیر تست',$2,true,'owner',$3,$3,now(),now())`,
      [id, `${OWNER.username}@staff.lillycho.invalid`, OWNER.username],
    )
    await q(
      `insert into account(id,"accountId","providerId","userId",password,"createdAt","updatedAt")
       values($1,$2,'credential',$2,$3,now(),now())`,
      [`e2e_${randomBytes(8).toString('hex')}`, id, await hashPassword(OWNER.password)],
    )
    await login(owner, OWNER.username, OWNER.password)
    check('owner signs in with username and password', path(owner) === '/admin', owner.url())
  }

  // --- Owner creates an admin ------------------------------------------------

  await owner.goto(`${BASE}/admin/admins`, { waitUntil: 'networkidle' })
  const create = owner.locator('form', { has: owner.getByRole('button', { name: 'ساخت حساب' }) })
  const fillCreate = async (confirm) => {
    await create.getByLabel('اسم').fill('ادمین تست')
    await create.getByLabel('نام کاربری').fill(ADMIN.username)
    await create.getByLabel('رمز عبور').fill(ADMIN.password)
    await create.getByLabel('تکرار رمز').fill(confirm)
    await create.getByRole('button', { name: 'ساخت حساب' }).click()
    await owner.waitForTimeout(2500)
  }
  await fillCreate('something-else-entirely')
  check('mismatched password confirmation is refused', (await text(owner)).includes('یکی نیستن'))
  await fillCreate(ADMIN.password)
  check('owner creates an admin from the panel', (await text(owner)).includes(`حساب ${ADMIN.username} ساخته شد`))
  const [created] = await q(`select role from "user" where username = $1`, [ADMIN.username])
  check('the new account is a plain admin', created?.role === 'admin')

  // --- The admin signs in ----------------------------------------------------

  const admin = await newPage()
  await login(admin, ADMIN.username, 'not-the-password')
  check('a wrong password is refused', path(admin) === '/admin/login' && (await text(admin)).includes('درست نیست'))
  await login(admin, ADMIN.username, ADMIN.password)
  check('admin signs in with username and password', path(admin) === '/admin', admin.url())
  await admin.goto(`${BASE}/admin/orders`, { waitUntil: 'networkidle' })
  check('admin can run the shop', path(admin) === '/admin/orders')
  await admin.goto(`${BASE}/admin/admins`, { waitUntil: 'networkidle' })
  check('a plain admin cannot manage staff', (await text(admin)).includes('فقط از حساب مدیر اصلی') &&
    (await admin.getByRole('button', { name: 'ساخت حساب' }).count()) === 0)
  await admin.goto(`${BASE}/account`, { waitUntil: 'networkidle' })
  check('staff are sent from /account to the panel', path(admin) === '/admin', admin.url())

  // --- Reset signs them out, removal locks them out --------------------------

  const row = owner.locator('li', { hasText: ADMIN.username })
  await owner.reload({ waitUntil: 'networkidle' })
  await row.getByRole('button', { name: 'تعیین رمز جدید' }).click()
  await row.getByLabel('رمز جدید').fill(ADMIN.next)
  await row.getByLabel('تکرار رمز').fill(ADMIN.next)
  await row.getByRole('button', { name: 'ذخیره رمز' }).click()
  await owner.waitForTimeout(2500)
  check('owner resets the admin password', (await text(owner)).includes('رمز عوض شد'))

  await admin.goto(`${BASE}/admin/orders`, { waitUntil: 'networkidle' })
  check('a reset ends the admin\'s existing session at once', path(admin) === '/admin/login', admin.url())
  await login(admin, ADMIN.username, ADMIN.password)
  check('the old password no longer works', path(admin) === '/admin/login')
  await login(admin, ADMIN.username, ADMIN.next)
  check('the new password works', path(admin) === '/admin')

  await owner.reload({ waitUntil: 'networkidle' })
  await row.getByRole('button', { name: 'حذف' }).click()
  await row.getByRole('button', { name: 'بله، حذف کن' }).click()
  await owner.waitForTimeout(2500)
  check('owner removes the admin', (await q(`select 1 from "user" where username = $1`, [ADMIN.username])).length === 0)
  await admin.goto(`${BASE}/admin`, { waitUntil: 'networkidle' })
  check('a removed admin is locked out', path(admin) === '/admin/login')

  // --- The owner forgot the password -----------------------------------------

  const forgot = await newPage()
  await forgot.goto(`${BASE}/admin/login`, { waitUntil: 'networkidle' })
  await forgot.getByRole('link', { name: 'رمزت رو یادت رفته؟' }).click()
  await forgot.waitForURL('**/admin/recover')
  check('a plain admin is told who can help', (await text(forgot)).includes('مدیرها و رمز'))
  const recover = async (username) => {
    await forgot.getByLabel(/^نام کاربری/).fill(username)
    await forgot.getByRole('button', { name: 'ساختن رمز تازه' }).click()
    await forgot.locator('form [role=alert], [data-password]').first().waitFor()
  }
  await recover(`e2e_nobody_${RUN}`)
  check('an unknown name gets no password', (await text(forgot)).includes('پیدا نشد') && (await forgot.getByLabel(/^نام کاربری/).inputValue()) === `e2e_nobody_${RUN}`)
  await forgot.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await recover(OWNER.username)
  const fresh = (await forgot.locator('[data-password]').textContent()).trim()
  check('the owner is shown a new random password', /^\w{16}$/.test(fresh))
  await forgot.getByRole('button', { name: 'کپی رمز تازه' }).click()
  await forgot.waitForTimeout(300)
  check('and can copy it', (await forgot.evaluate(() => navigator.clipboard.readText())) === fresh)
  await owner.goto(`${BASE}/admin`, { waitUntil: 'networkidle' })
  check('the sessions that were open end', path(owner) === '/admin/login')
  // Five sign-ins a minute are allowed, and this script has used them up.
  await q(`delete from rate_limit`)
  await login(owner, OWNER.username, OWNER.password)
  check('the old password no longer opens the panel', path(owner) === '/admin/login')
  await login(owner, OWNER.username, fresh)
  check('the new one does', path(owner) === '/admin', (await owner.locator('form [role=alert]').allTextContents()).join())
  const written = JSON.stringify(await q(`select detail from audit_log where action = 'staff.password.recover'`))
  check('it is in the audit log, without the password', written.includes(OWNER.username) && !written.includes(fresh))

  // --- Customers ------------------------------------------------------------

  const customerId = `e2e_${randomBytes(8).toString('hex')}`
  const token = randomBytes(24).toString('hex')
  await q(
    `insert into "user"(id,name,email,"emailVerified",role,"createdAt","updatedAt")
     values($1,'مشتری تست',$2,true,'user',now(),now())`,
    [customerId, `e2e-customer-${RUN}@lillycho.test`],
  )
  await q(
    `insert into session(id,token,"userId","expiresAt","createdAt","updatedAt")
     values($1,$2,$3,now()+interval '1 hour',now(),now())`,
    [`e2e_${randomBytes(8).toString('hex')}`, token, customerId],
  )
  const customer = await newPage(signed(token))
  await customer.goto(`${BASE}/admin/orders`, { waitUntil: 'networkidle' })
  check('a Google customer cannot open the panel', path(customer) === '/admin/login', customer.url())
  await customer.goto(`${BASE}/account/orders`, { waitUntil: 'networkidle' })
  check('the customer reaches their account', path(customer) === '/account/orders')
  await customer.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await customer.waitForTimeout(1500)
  await customer.getByRole('button', { name: 'باز کردن منو' }).click()
  check('header shows «حساب من» when signed in', (await customer.getByRole('link', { name: 'حساب من' }).count()) > 0)

  const visitor = await newPage()
  await visitor.goto(`${BASE}/category/crystals`, { waitUntil: 'networkidle' })
  await visitor.waitForTimeout(1500)
  await visitor.getByRole('button', { name: 'باز کردن منو' }).click()
  const signUp = visitor.getByRole('link', { name: 'ورود / ثبت‌نام' }).first()
  check('header offers sign-up to visitors', (await signUp.getAttribute('href')) === '/sign-in')
  await visitor.goto(`${BASE}/sign-in`, { waitUntil: 'networkidle' })
  check('the customer door is a phone or Google, never a password',
    (await visitor.getByRole('button', { name: 'فرستادن کد' }).count()) === 1 &&
    (await visitor.getByRole('button', { name: 'ورود با گوگل' }).count()) === 1 &&
    (await visitor.locator('input[type=password]').count()) === 0)

  // --- Rate limit (last: it blocks this IP's sign-ins for a minute) ----------

  for (let i = 0; i < 7; i++) {
    await login(visitor, OWNER.username, `wrong-${i}`)
    if ((await text(visitor)).includes('تعداد تلاش‌ها زیاد')) break
  }
  check('repeated wrong passwords are rate limited', (await text(visitor)).includes('تعداد تلاش‌ها زیاد'))

  await browser.close()
} catch (error) {
  console.error(error)
  failures.push(String(error?.message ?? error))
} finally {
  await q(`delete from "user" where username like $1 or email = $2`, [`e2e%${RUN}`, `e2e-customer-${RUN}@lillycho.test`])
  if (ranSetup) await q(`delete from setting where key = 'staff.setup_claimed'`)
  await q(`delete from rate_limit`)
  await browser.close().catch(() => {})
  await db.end()
}

console.log(failures.length ? `\n${failures.length} failures` : '\nAll staff flows pass.')
if (failures.length) process.exitCode = 1
