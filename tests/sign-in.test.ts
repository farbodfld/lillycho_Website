import { afterAll, beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth'
import { isPlaceholderEmail } from '@/lib/account-email'
import { googleEnabled, googleErrorFa, GOOGLE_TIMEOUT_MS } from '@/lib/google'
import { forgetOldRows } from '@/lib/cleanup'
import { placeOrderAction } from '@/app/actions/checkout'
import { linkPhoneAction, requestCodeAction, signInWithCodeAction, type SentCode } from '@/app/actions/sign-in'
import { GET as authRoute } from '@/app/api/auth/[...all]/route'
import type { Result } from '@/lib/result'
import { as, visitor, type Visitor } from './context'
import {
  checkoutForm, cleanUp, guestWithCart, makeProduct, makeUser, orderNumberIn, testEmail, testPhone,
} from './fixtures'

const BASE = process.env.BETTER_AUTH_URL as string
let phone: string

beforeEach(() => {
  phone = testPhone()
  vi.stubEnv('DEMO_PHONE_NUMBERS', phone)
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
afterAll(cleanUp)

const ask = async (who: Visitor, number = phone) =>
  (await as(who, () => requestCodeAction({ phone: number }))).value as Result<SentCode>
const enter = async (who: Visitor, code: string, number = phone) =>
  (await as(who, () => signInWithCodeAction({ phone: number, code }))).value as Result
const link = async (who: Visitor, code: string, number = phone) =>
  (await as(who, () => linkPhoneAction({ phone: number, code }))).value as Result
/** Forgets that a code was just sent, as if a minute had passed. */
const minuteLater = () => db.actionLimit.deleteMany({ where: { key: { startsWith: 'sms.resend:' } } })
async function codeFor(who: Visitor, number = phone) {
  const sent = await ask(who, number)
  if (!sent.ok) throw new Error(sent.message)
  return sent.data.demoCode as string
}
const wrong = (code: string) => (code === '11111' ? '22222' : '11111')
const byPhone = (number = phone) => db.user.findUnique({ where: { phoneNumber: number } })
const message = (result: Result<unknown>) => (result.ok ? 'ok' : result.message)

async function guestOrder(extra: Record<string, string>) {
  const { variantId } = await makeProduct()
  const who = await guestWithCart(variantId)
  const form = await checkoutForm(extra)
  const { redirect } = await as(who, () => placeOrderAction(null, form))
  return orderNumberIn(redirect) as string
}
const ownerOf = async (orderNumber: string) =>
  (await db.order.findUniqueOrThrow({ where: { orderNumber } })).userId

describe('sign-in with a phone', () => {
  it('creates the account the first time and finds it the next', async () => {
    const first = visitor()
    const code = await codeFor(first)
    expect(code).toMatch(/^\d{5}$/)
    expect(await enter(first, code)).toMatchObject({ ok: true })
    expect([...first.cookies.keys()].join()).toContain('session_token')

    const user = await byPhone()
    expect(user).toMatchObject({ role: 'user', phone, phoneNumberVerified: true, emailVerified: false })
    expect(isPlaceholderEmail(user!.email)).toBe(true)
    expect(user!.email).not.toContain(phone)

    await minuteLater()
    const again = visitor()
    expect(await enter(again, await codeFor(again))).toMatchObject({ ok: true })
    expect((await byPhone())?.id).toBe(user!.id)
    expect(await db.user.count({ where: { phoneNumber: phone } })).toBe(1)
  })

  it('reads +98, 0098 and Persian digits as the same number', async () => {
    const persian = (value: string) => value.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)])
    const forms = [`+98${phone.slice(1)}`, `0098 ${phone.slice(1)}`, persian(phone)]
    for (const form of forms) {
      await minuteLater()
      expect(await ask(visitor(), form)).toMatchObject({ ok: true, data: { phone } })
    }
    const who = visitor()
    await minuteLater()
    expect(await enter(who, persian(await codeFor(who)), forms[0])).toMatchObject({ ok: true })
  })

  it('refuses a wrong code, and the right one after five wrong ones', async () => {
    const who = visitor()
    const code = await codeFor(who)
    for (let i = 0; i < 5; i++) expect(message(await enter(who, wrong(code)))).toContain('درست نیست')
    expect(message(await enter(who, code))).toContain('باطل شد')
    expect(message(await enter(who, code))).toContain('معتبر نیست')
    expect(await byPhone()).toBeNull()
  })

  it('refuses a code after two minutes, and a code that was used', async () => {
    const who = visitor()
    const code = await codeFor(who)
    const row = { identifier: `phone-number-otp-${phone}` }
    const { expiresAt } = await db.verification.findFirstOrThrow({ where: row })
    const left = expiresAt.getTime() - Date.now()
    expect(left).toBeGreaterThan(100_000)
    expect(left).toBeLessThanOrEqual(121_000)
    await db.verification.updateMany({ where: row, data: { expiresAt: new Date(Date.now() - 1000) } })
    expect(message(await enter(who, code))).toMatch(/مهلت این کد تموم شده|معتبر نیست/)

    await minuteLater()
    const fresh = await codeFor(who)
    expect(await enter(who, fresh)).toMatchObject({ ok: true })
    expect(message(await enter(visitor(), fresh))).toContain('معتبر نیست')
  })

  it('waits a minute between codes, and stops at five an hour', async () => {
    const who = visitor()
    const both = await Promise.all([ask(who), ask(visitor())])
    expect(both.filter((result) => result.ok)).toHaveLength(1)
    expect(both.map(message).join()).toContain('ثانیه دیگه')
    for (let i = 0; i < 4; i++) {
      await minuteLater()
      expect(await ask(who)).toMatchObject({ ok: true })
    }
    await minuteLater()
    expect(await ask(who)).toMatchObject({ ok: false })
  })

  it('does not say whether a number has an account', async () => {
    const who = visitor()
    await enter(who, await codeFor(who))
    await minuteLater()
    const known = await ask(visitor())
    const knownWrong = await enter(visitor(), wrong(known.ok ? known.data.demoCode! : ''))
    const stranger = testPhone()
    vi.stubEnv('DEMO_PHONE_NUMBERS', `${phone},${stranger}`)
    const unknown = await ask(visitor(), stranger)
    const unknownWrong = await enter(visitor(), wrong(unknown.ok ? unknown.data.demoCode! : ''), stranger)
    expect(Object.keys(known.ok ? known.data : {})).toEqual(Object.keys(unknown.ok ? unknown.data : {}))
    expect(knownWrong).toEqual(unknownWrong)
  })

  it('sends nothing to other numbers, nor to any number on the real site', async () => {
    expect(message(await ask(visitor(), testPhone()))).toContain('نسخه‌ی نمایشی')
    vi.stubEnv('APP_ENV', 'production')
    expect(message(await ask(visitor()))).toContain('فعال نشده')
    expect(await db.verification.count({ where: { identifier: { contains: phone } } })).toBe(0)
  })

  it('has no other entrance than our own actions', async () => {
    const paths = ['phone-number/send-otp', 'phone-number/verify', 'sign-in/phone-number', 'phone-number/request-password-reset', 'phone-number/reset-password']
    for (const path of paths) {
      const response = await auth.handler(
        new Request(`${BASE}/api/auth/${path}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', origin: BASE, 'x-forwarded-for': visitor().ip },
          body: JSON.stringify({ phoneNumber: phone, code: '12345' }),
        }),
      )
      expect(response.status, path).toBe(404)
    }
  })

  it('moves the guest cart into the account', async () => {
    const { variantId } = await makeProduct()
    const who = await guestWithCart(variantId, 2)
    await enter(who, await codeFor(who))
    const cart = await db.cart.findUnique({ where: { userId: (await byPhone())!.id }, include: { items: true } })
    expect(cart?.items).toMatchObject([{ variantId, quantity: 2 }])
  })

  it('never opens a staff account', async () => {
    const staff = await makeUser('admin')
    await db.user.update({ where: { id: staff.id }, data: { phoneNumber: phone, phoneNumberVerified: true } })
    const who = visitor()
    expect(await enter(who, await codeFor(who))).toMatchObject({ ok: false })
    expect(who.cookies.size).toBe(0)
    expect(await db.session.count({ where: { userId: staff.id } })).toBe(1)
  })
})

describe('guest orders', () => {
  it('join the account of a confirmed phone, and nobody else\'s', async () => {
    const mine = await guestOrder({ customerPhone: phone })
    const other = await guestOrder({})

    // Typing the number into a profile proves nothing.
    const typed = await makeUser()
    await db.user.update({ where: { id: typed.id }, data: { phone } })
    expect(await ownerOf(mine)).toBeNull()

    const who = visitor()
    await enter(who, await codeFor(who))
    expect(await ownerOf(mine)).toBe((await byPhone())!.id)
    expect(await ownerOf(other)).toBeNull()
  })
})

describe('adding a phone to an account', () => {
  it('needs the code, then brings that phone\'s orders along', async () => {
    const order = await guestOrder({ customerPhone: phone })
    const user = await makeUser()
    const code = await codeFor(user.visitor)
    expect(message(await link(user.visitor, wrong(code)))).toContain('درست نیست')
    expect((await byPhone())).toBeNull()
    expect(await link(user.visitor, code)).toMatchObject({ ok: true })
    expect(await byPhone()).toMatchObject({ id: user.id, email: user.email, phoneNumberVerified: true })
    expect(await ownerOf(order)).toBe(user.id)
  })

  it('explains and stops when the phone belongs to another account', async () => {
    const first = visitor()
    await enter(first, await codeFor(first))
    const owner = (await byPhone())!.id
    const second = await makeUser()
    await minuteLater()
    expect(message(await link(second.visitor, await codeFor(second.visitor)))).toContain('یه حساب دیگه')
    expect((await byPhone())!.id).toBe(owner)
    expect((await db.user.findUniqueOrThrow({ where: { id: second.id } })).phoneNumber).toBeNull()
  })

  it('is refused for staff and for a visitor who is not signed in', async () => {
    const staff = await makeUser('admin')
    expect(await link(staff.visitor, await codeFor(staff.visitor))).toMatchObject({ ok: false })
    expect((await as(visitor(), () => linkPhoneAction({ phone, code: '12345' }))).redirect).toContain('/sign-in')
    expect(await byPhone()).toBeNull()
  })
})

// ─── Google ─────────────────────────────────────────────────────────────────

const cookieHeader = (who: Visitor) => [...who.cookies].map(([k, v]) => `${k}=${v}`).join('; ')
function keepCookies(who: Visitor, response: Response) {
  for (const line of response.headers.getSetCookie()) {
    const [pair] = line.split(';')
    const at = pair.indexOf('=')
    if (pair.slice(at + 1)) who.cookies.set(pair.slice(0, at), pair.slice(at + 1))
    else who.cookies.delete(pair.slice(0, at))
  }
}

interface Profile { sub: string; email: string; name?: string; email_verified?: boolean }
/** Google's token server: answers with this person, or not at all. */
function google(answer: Profile | 'silent' | 'down') {
  vi.stubGlobal('fetch', async (input: unknown) => {
    const url = String(input instanceof Request ? input.url : input)
    if (!url.startsWith('https://oauth2.googleapis.com/token')) throw new Error(`unexpected request to ${url}`)
    if (answer === 'down') throw new TypeError('fetch failed')
    if (answer === 'silent') return new Promise<Response>(() => {})
    const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
    const id_token = `${part({ alg: 'none' })}.${part({ email_verified: true, name: 'مشتری گوگل', ...answer })}.x`
    return Response.json({ access_token: 'a', id_token, token_type: 'Bearer', expires_in: 3600 })
  })
}

/** Goes to Google and comes back; returns where the visitor ends up. */
async function throughGoogle(who: Visitor, path: 'sign-in/social' | 'link-social' = 'sign-in/social') {
  const start = await auth.handler(
    new Request(`${BASE}/api/auth/${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: BASE, cookie: cookieHeader(who), 'x-forwarded-for': who.ip },
      body: JSON.stringify({ provider: 'google', callbackURL: '/account', errorCallbackURL: '/sign-in' }),
    }),
  )
  keepCookies(who, start)
  const { url } = await start.json()
  const state = new URL(url).searchParams.get('state')
  const back = await authRoute(
    new Request(`${BASE}/api/auth/callback/google?code=c&state=${state}`, {
      headers: { cookie: cookieHeader(who), 'x-forwarded-for': who.ip },
    }),
  )
  keepCookies(who, back)
  return back.headers.get('location') ?? ''
}

describe('sign-in with Google', () => {
  it('creates an account, and brings orders with that verified email', async () => {
    const email = testEmail()
    const order = await guestOrder({ customerEmail: email })
    google({ sub: email, email })
    expect(await throughGoogle(visitor())).toMatch(/\/account$/)
    const user = await db.user.findUniqueOrThrow({ where: { email } })
    expect(user).toMatchObject({ role: 'user', emailVerified: true, phoneNumber: null })
    expect(await ownerOf(order)).toBe(user.id)
    google({ sub: email, email })
    expect(await throughGoogle(visitor())).toMatch(/\/account$/)
    expect(await db.user.count({ where: { email } })).toBe(1)
  })

  it('does not take over an account just because the email is the same', async () => {
    const existing = await makeUser()
    google({ sub: existing.id, email: existing.email })
    const where = await throughGoogle(visitor())
    expect(where).toContain('error=account_not_linked')
    expect(googleErrorFa('account_not_linked')).toContain('از توی حسابت وصل کن')
    expect(await db.account.count({ where: { userId: existing.id } })).toBe(0)
  })

  it('can be connected to a phone account, which then has a real email', async () => {
    const who = visitor()
    await enter(who, await codeFor(who))
    const email = testEmail()
    const order = await guestOrder({ customerEmail: email })
    google({ sub: email, email })
    expect(await throughGoogle(who, 'link-social')).toMatch(/\/account$/)
    const user = await byPhone()
    expect(user).toMatchObject({ email, emailVerified: true, name: 'مشتری گوگل' })
    expect(await ownerOf(order)).toBe(user!.id)

    // Both doors now lead to the same account.
    google({ sub: email, email })
    const elsewhere = visitor()
    expect(await throughGoogle(elsewhere)).toMatch(/\/account$/)
    expect(await db.session.count({ where: { userId: user!.id } })).toBe(2)
  })

  it('explains and stops when that Google account belongs to another account', async () => {
    const email = testEmail()
    google({ sub: email, email })
    await throughGoogle(visitor())
    const who = visitor()
    await enter(who, await codeFor(who))
    const where = await throughGoogle(who, 'link-social')
    expect(where).toContain('error=account_already_linked_to_different_user')
    expect(isPlaceholderEmail((await byPhone())!.email)).toBe(true)
  })

  it('cannot be connected to a staff account', async () => {
    const staff = await makeUser('admin')
    const email = testEmail()
    google({ sub: email, email })
    expect(await throughGoogle(staff.visitor, 'link-social')).toContain('error=')
    expect(await db.account.count({ where: { userId: staff.id } })).toBe(0)
  })

  it('returns to the sign-in page when Google is down or silent', async () => {
    google('down')
    expect(await throughGoogle(visitor())).toMatch(/\/sign-in\?.*error=/)

    google('silent')
    const from = Date.now()
    expect(await throughGoogle(visitor())).toContain('/sign-in?error=timeout')
    expect(Date.now() - from).toBeLessThan(GOOGLE_TIMEOUT_MS + 6000)
    expect(googleErrorFa('timeout')).toContain('با پیامک وارد شو')
  })

  it('is off without its keys or when switched off', async () => {
    const keys = { GOOGLE_CLIENT_ID: 'a', GOOGLE_CLIENT_SECRET: 'b' }
    expect(googleEnabled(keys)).toBe(true)
    expect(googleEnabled({ ...keys, GOOGLE_SIGN_IN: 'off' })).toBe(false)
    expect(googleEnabled({})).toBe(false)

    vi.stubEnv('GOOGLE_SIGN_IN', 'off')
    vi.resetModules()
    const { auth: without } = await import('@/lib/auth')
    const response = await without.handler(
      new Request(`${BASE}/api/auth/sign-in/social`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: BASE, 'x-forwarded-for': visitor().ip },
        body: JSON.stringify({ provider: 'google', callbackURL: '/account' }),
      }),
    )
    expect(response.status).toBe(404)
  })
})

describe('the daily job', () => {
  it('forgets expired sign-ins and codes, and keeps the rest', async () => {
    const user = await makeUser()
    const who = visitor()
    await codeFor(who)
    const old = await db.session.create({
      data: { id: `${user.id}_old`, token: `${user.id}_old`, userId: user.id, expiresAt: new Date(Date.now() - 1000) },
    })
    await forgetOldRows()
    expect(await db.session.findUnique({ where: { id: old.id } })).toBeNull()
    expect(await db.session.count({ where: { userId: user.id } })).toBe(1)
    expect(await db.verification.count({ where: { identifier: `phone-number-otp-${phone}` } })).toBe(1)
  })
})
