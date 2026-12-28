'use client'

import { signInWithCodeAction } from '@/app/actions/sign-in'
import { site } from '@/data/site'
import { GoogleMark } from '@/components/auth/GoogleMark'
import { PhoneCodeForm } from '@/components/auth/PhoneCodeForm'
import { useGoogle } from '@/components/auth/useGoogle'
import { Button } from '@/components/ui/Button'

/**
 * Customer sign-in — and sign-up, which is the same thing here: the first
 * sign-in creates the account. Staff do not use this page; they sign in with a
 * username and password at /admin/login.
 *
 * The phone comes first: everybody who orders here has one, it is what gets a
 * parcel delivered, and it works where Google does not.
 */
export function SignInPanel({
  next,
  googleOn,
  noteFa,
  problemFa,
}: {
  next: string
  googleOn: boolean
  noteFa: string | null
  /** Why coming back from Google did not work, if it did not. */
  problemFa: string | null
}) {
  const google = useGoogle('sign-in', next)
  const problem = google.error ?? (google.pending ? null : problemFa)

  return (
    <div className="w-full max-w-sm">
      <div className="text-center">
        <p className="font-latin text-3xl text-cream">{site.nameLatin}</p>
        <h1 className="font-display mt-4 text-2xl leading-snug text-cream">ورود یا ساخت حساب</h1>
        <p className="mt-3 text-sm leading-loose text-mauve">
          اولین باری که وارد بشی، حسابت خودکار ساخته می‌شه و رمزی لازم نیست.
        </p>
      </div>

      {problem && (
        <p role="alert" className="mt-6 border-s-2 border-ruby ps-4 text-sm leading-loose text-mauve">
          {problem}
        </p>
      )}

      <section aria-labelledby="sms-heading" className="mt-8">
        <h2 id="sms-heading" className="mb-4 font-display text-lg text-cream">
          ورود با پیامک
        </h2>
        <PhoneCodeForm
          noteFa={noteFa}
          submitFa="ورود"
          check={signInWithCodeAction}
          // A full load, so the header, the cart and every page see the account.
          onDone={() => window.location.assign(next)}
        />
      </section>

      {googleOn && (
        <>
          <p className="my-7 flex items-center gap-4 text-2xs text-lilac before:h-px before:flex-1 before:bg-lilac/20 after:h-px after:flex-1 after:bg-lilac/20">
            یا
          </p>
          <Button variant="secondary" size="lg" className="w-full" onClick={google.start} loading={google.pending}>
            <GoogleMark />
            ورود با گوگل
          </Button>
        </>
      )}

      <p className="mt-8 text-2xs leading-loose text-lilac">
        اگه قبلاً بدون حساب سفارش دادی، با همون شماره{googleOn && ' یا همون ایمیل گوگل'} وارد شو تا
        اون سفارش‌ها هم توی حسابت بیان. خرید بدون حساب هم همچنان ممکنه.
      </p>
    </div>
  )
}
