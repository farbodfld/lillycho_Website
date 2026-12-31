/**
 * The owner's block for the AI in the settings, on a phone: the connection, the
 * test button, today's use and the switch. Other staff do not see it, and a
 * site without a connection says so and works as usual.
 *
 *   DEMO_URL=… node scripts/flows-ai.mjs
 *
 * The site at DEMO_URL talks to a stand-in for the model; BASE_URL has none.
 */
import { createHmac, randomBytes } from 'node:crypto'
import { chromium } from 'playwright'
import { connectTestDb } from './lib/test-db.mjs'

const BASE = process.env.BASE_URL ?? 'http://localhost:3100'
const DEMO = process.env.DEMO_URL ?? 'http://localhost:3101'
const db = await connectTestDb()
const failures = []
const check = (label, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `  — ${detail}` : ''}`)
  if (!ok) failures.push(label)
}

const people = []
async function signIn(role) {
  const id = `e2e_ai_${randomBytes(6).toString('hex')}`
  const token = randomBytes(24).toString('hex')
  people.push(id)
  await db.query(`insert into "user"(id,name,email,"emailVerified",role,"createdAt","updatedAt") values($1,'تست',$1 || '@lillycho.test',true,$2,now(),now())`, [id, role])
  await db.query(`insert into session(id,token,"userId","expiresAt","createdAt","updatedAt") values($1,$2,$1,now()+interval '1 hour',now(),now())`, [id, token])
  return encodeURIComponent(`${token}.${createHmac('sha256', process.env.BETTER_AUTH_SECRET).update(token).digest('base64')}`)
}

const browser = await chromium.launch()
async function settings(base, cookie) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'fa-IR' })
  await context.addCookies([{ name: 'better-auth.session_token', value: cookie, url: base }])
  const page = await context.newPage()
  page.setDefaultTimeout(15_000)
  await page.goto(`${base}/admin/settings`, { waitUntil: 'networkidle' })
  return page
}

try {
  const [owner, admin] = [await signIn('owner'), await signIn('admin')]
  const block = (page) => page.getByRole('region', { name: 'هوش مصنوعی' })

  const page = await settings(DEMO, owner)
  const ai = block(page)
  check('the owner sees the connection', (await ai.innerText()).includes('test-model'))
  check('the key is nowhere on the page', !(await page.content()).includes('test-key'))
  await ai.getByRole('button', { name: 'امتحان اتصال' }).click()
  await ai.getByRole('status').filter({ hasText: 'جواب داد' }).waitFor()
  check('the test button says how long it took', /ثانیه/.test(await ai.getByRole('status').last().innerText()))
  await page.reload({ waitUntil: 'networkidle' })
  const text = await ai.innerText()
  check('it counts and is remembered', /[۱-۹][۰-۹]* از ۲۲۰ درخواست/.test(text) && text.includes('جواب داد، توی'), text.replace(/\s+/g, ' ').slice(0, 260))

  const toggle = ai.getByRole('checkbox', { name: 'روشن باشه' })
  await toggle.uncheck()
  await ai.getByRole('button', { name: 'ذخیره' }).click()
  await ai.getByText('خاموش شد.').waitFor()
  await page.reload({ waitUntil: 'networkidle' })
  check('the switch stays off', !(await toggle.isChecked()))
  await toggle.check()
  await ai.getByRole('button', { name: 'ذخیره' }).click()
  await ai.getByText('روشن شد.').waitFor()
  await page.reload({ waitUntil: 'networkidle' })
  check('and on again', await toggle.isChecked())
  const width = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth])
  check('it fits a phone', width[0] <= width[1], width.join(' / '))
  const small = await ai.locator('button').evaluateAll((all) => all.filter((one) => one.getBoundingClientRect().height < 44).length)
  check('buttons are big enough for a thumb', small === 0)

  check('other staff do not see it', (await block(await settings(DEMO, admin)).count()) === 0)
  const off = block(await settings(BASE, owner))
  check('without a connection it says so', (await off.innerText()).includes('تنظیم نشده') && (await off.getByRole('button', { name: 'امتحان اتصال' }).isDisabled()))
} catch (error) {
  check('ran to the end', false, String(error).slice(0, 400))
} finally {
  await browser.close()
  await db.query(`delete from setting where key like 'ai.%'`)
  await db.query('delete from audit_log where "actorId" = any($1)', [people])
  await db.query('delete from "user" where id = any($1)', [people])
  await db.end()
}
console.log(failures.length ? `\nFAILED: ${failures.length}` : '\nAll checks pass.')
process.exitCode = failures.length ? 1 : 0
