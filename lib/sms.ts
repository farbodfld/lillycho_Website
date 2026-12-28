import 'server-only'
import { isDemo } from '@/lib/app-env'
import { mobile } from '@/lib/validation'

/**
 * Sign-in codes by SMS.
 *
 * No provider is connected yet, so no text message is ever sent. In the demo the
 * numbers in DEMO_PHONE_NUMBERS can still sign in, with their code shown on the
 * page. Everything around it (limits, expiry, attempts) is the real thing, so
 * connecting a provider only means filling in `canText` and `textCode`.
 */

/** Numbers that may sign in to the demo. Always empty outside it. */
export function demoNumbers(env: Record<string, string | undefined> = process.env): string[] {
  if (!isDemo(env)) return []
  return (env.DEMO_PHONE_NUMBERS ?? '').split(/[\s,،]+/).flatMap((entry) => {
    const parsed = mobile.safeParse(entry)
    return parsed.success ? [parsed.data] : []
  })
}

/** Whether a code can reach this number. */
export const canText = (phone: string) => demoNumbers().includes(phone)

export async function textCode(phone: string) {
  if (!canText(phone)) throw new Error('No SMS provider is configured.')
}

export const cannotTextFa = () =>
  isDemo()
    ? 'پیامک توی نسخه‌ی نمایشی فعال نیست و فقط شماره‌های آزمایشی کار می‌کنن.'
    : 'ورود با پیامک هنوز فعال نشده.'
