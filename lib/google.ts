/**
 * Sign-in with Google is there when its keys are, and `GOOGLE_SIGN_IN=off`
 * turns it off without touching them. Without it nothing else changes: the
 * button is not rendered and the endpoint does not exist.
 */
export const googleEnabled = (env: Record<string, string | undefined> = process.env) =>
  Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) && env.GOOGLE_SIGN_IN !== 'off'

/** How long to wait for Google's server before giving up on it. */
export const GOOGLE_TIMEOUT_MS = 8_000

const REASONS: Record<string, string> = {
  access_denied: 'ورود با گوگل کامل نشد. هر وقت خواستی دوباره امتحان کن.',
  account_not_linked:
    'این ایمیل قبلاً یه حساب داره که به گوگل وصل نیست. با همون راه قبلی وارد شو و گوگل رو از توی حسابت وصل کن.',
  account_already_linked_to_different_user:
    'این حساب گوگل قبلاً به یه حساب دیگه‌ی لی‌لی‌چو وصل شده. حساب‌ها رو با هم یکی نمی‌کنیم؛ اگه اون یکی هم مال خودته، با گوگل واردش شو.',
}
export const GOOGLE_SILENT = 'گوگل جواب نداد. با پیامک وارد شو یا چند دقیقه دیگه دوباره امتحان کن.'

/** What to tell somebody who came back from Google with `?error=`. */
export const googleErrorFa = (code: unknown) =>
  typeof code === 'string' && code ? (REASONS[code.toLowerCase()] ?? GOOGLE_SILENT) : null
