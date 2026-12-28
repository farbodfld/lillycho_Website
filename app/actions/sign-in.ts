'use server'

import { headers } from 'next/headers'
import { z } from 'zod'
import { isDemo } from '@/lib/app-env'
import { auth } from '@/lib/auth'
import { requireUser } from '@/lib/auth/dal'
import { currentShopper } from '@/lib/cart'
import { db } from '@/lib/db'
import { guarded } from '@/lib/guarded'
import { allow, secondsToWait } from '@/lib/rate-limit'
import { fail, ok, TOO_MANY, type Result } from '@/lib/result'
import { attachGuestOrders } from '@/lib/shop/guest-orders'
import { cannotTextFa, canText } from '@/lib/sms'
import { invalid, mobile, toLatinDigits } from '@/lib/validation'

/**
 * Sign-in with a code sent to a phone.
 *
 * These are the only way in: Better Auth's own phone endpoints are closed
 * (lib/auth.ts), so nothing gets around the limits here. No answer says whether
 * a number already has an account; only its owner, once the code is right, may
 * learn that.
 */
const RESEND_SECONDS = 60

const PhoneInput = z.object({ phone: mobile })
const CodeInput = PhoneInput.extend({
  code: z
    .string()
    .transform((value) => toLatinDigits(value).replace(/\s/g, ''))
    .refine((value) => /^\d{5}$/.test(value), 'کد ۵ رقمیه.'),
})

export interface SentCode {
  phone: string
  resendIn: number
  /** The code itself, in the demo only, where no message is sent. */
  demoCode: string | null
}

export async function requestCodeAction(input: unknown): Promise<Result<SentCode>> {
  return guarded('sign-in code', async () => {
    const parsed = PhoneInput.safeParse(input)
    if (!parsed.success) return invalid(parsed.error)
    const { phone } = parsed.data
    if (!canText(phone)) return fail(cannotTextFa())

    const wait = await secondsToWait('sms.resend', phone, RESEND_SECONDS)
    if (wait > 0) return fail(`کد قبلی تازه فرستاده شده. ${wait.toLocaleString('fa-IR')} ثانیه دیگه دوباره امتحان کن.`)
    const { ip } = await currentShopper()
    if (!(await allow({ 'sms.phone': phone, 'sms.phone.day': phone, 'sms.ip': ip }))) return fail(TOO_MANY)

    await auth.api.sendPhoneNumberOTP({ body: { phoneNumber: phone }, headers: await headers() })
    return ok({ phone, resendIn: RESEND_SECONDS, demoCode: isDemo() ? await readCode(phone) : null })
  })
}

async function readCode(phone: string) {
  const row = await db.verification.findFirst({
    where: { identifier: `phone-number-otp-${phone}` },
    orderBy: { createdAt: 'desc' },
  })
  return row?.value.split(':')[0] ?? null
}

const OTHER_ACCOUNT =
  'این شماره مال یه حساب دیگه‌ست. حساب‌ها رو با هم یکی نمی‌کنیم؛ اگه اون حساب هم مال خودته، از این حساب خارج شو و با همین شماره وارد شو.'

const REASONS: Record<string, string> = {
  INVALID_OTP: 'کد درست نیست. دوباره نگاه کن.',
  OTP_EXPIRED: 'مهلت این کد تموم شده. یه کد جدید بگیر.',
  OTP_NOT_FOUND: 'این کد دیگه معتبر نیست. یه کد جدید بگیر.',
  TOO_MANY_ATTEMPTS: 'کد رو چند بار اشتباه زدی و باطل شد. یه کد جدید بگیر.',
  PHONE_NUMBER_EXIST: OTHER_ACCOUNT,
}

/** Runs a check of a code and turns its refusal into a sentence. */
async function checkCode(
  input: unknown,
  check: (phoneNumber: string, code: string) => Promise<unknown>,
): Promise<Result> {
  const parsed = CodeInput.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)
  const { ip } = await currentShopper()
  if (!(await allow({ 'sms.try.ip': ip }))) return fail(TOO_MANY)
  try {
    await check(parsed.data.phone, parsed.data.code)
    return ok(null)
  } catch (cause) {
    const code = (cause as { body?: { code?: string } })?.body?.code
    if (code && REASONS[code]) return fail(REASONS[code])
    throw cause
  }
}

/** Signs in, creating the account the first time. */
export async function signInWithCodeAction(input: unknown): Promise<Result> {
  return guarded('phone sign-in', () =>
    checkCode(input, async (phoneNumber, code) =>
      auth.api.verifyPhoneNumber({ body: { phoneNumber, code }, headers: await headers() }),
    ),
  )
}

/** Adds a confirmed number to the account that is signed in. */
export async function linkPhoneAction(input: unknown): Promise<Result> {
  return guarded('phone link', async () => {
    const { id } = await requireUser()
    const user = await db.user.findUniqueOrThrow({ where: { id } })
    if (user.role !== 'user') return fail('حساب مدیر به شماره وصل نمی‌شه.')
    if (user.phoneNumber) return fail('حسابت از قبل یه شماره داره.')

    const linked = await checkCode(input, async (phoneNumber, code) =>
      auth.api.verifyPhoneNumber({
        body: { phoneNumber, code, updatePhoneNumber: true },
        headers: await headers(),
      }),
    )
    if (linked.ok) await attachGuestOrders(id)
    return linked
  })
}
