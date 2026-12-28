'use client'

import { useState } from 'react'
import { signIn } from '@/lib/auth-client'
import { site } from '@/data/site'
import { Button } from '@/components/ui/Button'

/**
 * Customer sign-in — and sign-up, which is the same thing here: the first
 * Google sign-in creates the account. Staff do not use this page; they sign in
 * with a username and password at /admin/login.
 *
 * One provider, because the point is to get someone from "interested" to "has
 * an account" before they lose patience. The phone number — which is what
 * actually gets an order delivered in Iran — is collected later, in the profile
 * and at checkout, rather than gating the account on it.
 */
export function SignInPanel({ next }: { next: string }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const start = async () => {
    setPending(true)
    setError(null)
    try {
      await signIn.social({ provider: 'google', callbackURL: next })
    } catch {
      setError('ورود انجام نشد. یک بار دیگه امتحان کن.')
      setPending(false)
    }
  }

  return (
    <div className="w-full max-w-sm text-center">
      <p className="font-latin text-3xl text-cream">{site.nameLatin}</p>
      <h1 className="font-display mt-4 text-2xl leading-snug text-cream">
        ورود یا ساخت حساب
      </h1>
      <p className="mt-3 text-sm leading-loose text-mauve">
        اولین باری که با گوگل وارد بشی، حسابت خودکار ساخته می‌شه — رمز جدیدی لازم نیست.
      </p>
      <ul className="mt-5 space-y-1.5 text-start text-sm leading-loose text-mauve">
        <li>· پیگیری وضعیت سفارش‌ها و دیدن سفارش‌های قبلی</li>
        <li>· آدرس‌های ذخیره‌شده، برای خرید سریع‌تر</li>
        <li>· دسترسی به دوره‌هایی که خریدی</li>
      </ul>

      <Button size="lg" className="mt-8 w-full" onClick={start} loading={pending}>
        <GoogleMark />
        ادامه با گوگل
      </Button>

      {error && (
        <p role="alert" className="mt-4 text-2xs text-ruby">
          {error}
        </p>
      )}

      <p className="mt-8 text-2xs leading-loose text-lilac">
        اگه قبلاً بدون حساب سفارش دادی و همین ایمیل گوگل رو وارد کرده بودی، اون سفارش‌ها هم
        توی حسابت میان. خرید بدون حساب هم همچنان ممکنه.
      </p>
    </div>
  )
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden focusable="false">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.9 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.0 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.2-.1-2.3-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.0 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.1-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.1-4.1 5.6l6.2 5.2C39.1 35.6 44 30.5 44 24c0-1.2-.1-2.3-.4-3.5z" />
    </svg>
  )
}
