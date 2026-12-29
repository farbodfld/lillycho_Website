import { realEmail } from '@/lib/account-email'
import { requireUser } from '@/lib/auth/dal'
import { googleEnabled, googleErrorFa } from '@/lib/google'
import { cannotTextFa } from '@/lib/sms'
import { isDemo } from '@/lib/app-env'
import { LinkGoogle, LinkPhone } from '@/components/account/SignInMethods'
import { db } from '@/lib/db'
import { ProfileForm } from '@/components/account/AccountForms'

export const dynamic = 'force-dynamic'

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>
}) {
  const sessionUser = await requireUser()
  // Read from the database, not the session: the session cookie caches the user
  // for a few minutes, and someone who just saved their phone should see it.
  const user = await db.user.findUniqueOrThrow({
    where: { id: sessionUser.id },
    include: { accounts: { where: { providerId: 'google' }, select: { id: true } } },
  })
  const email = realEmail(user.email)
  const googleLinked = user.accounts.length > 0
  const problem = googleErrorFa((await searchParams).error)

  return (
    <div className="space-y-12">
      <section aria-labelledby="profile-heading">
        <h2 id="profile-heading" className="font-display text-xl text-strong">
          پروفایل
        </h2>
        <p className="mt-2 mb-6 text-sm text-body">
          {email && (
            <>
              ایمیل: <span dir="ltr">{email}</span>
            </>
          )}
        </p>
        {!user.phone && (
          <p className="mb-6 max-w-md border-s-2 border-brand ps-4 text-sm leading-loose text-body">
            شماره موبایلت رو اضافه کن تا برای هماهنگی ارسال راحت پیدات کنیم.
          </p>
        )}
        <ProfileForm name={user.name ?? ''} phone={user.phone ?? ''} />
      </section>

      <section aria-labelledby="methods-heading">
        <h2 id="methods-heading" className="font-display text-xl text-strong">
          راه‌های ورود
        </h2>
        <p className="mt-2 max-w-md text-sm leading-loose text-body">
          با هر کدوم که وصل باشه وارد همین حساب می‌شی.
        </p>
        {problem && (
          <p role="alert" className="mt-4 max-w-md border-s-2 border-danger ps-4 text-sm leading-loose text-body">
            {problem}
          </p>
        )}
        <dl className="mt-6 max-w-md divide-y divide-line border-y border-line">
          <div className="py-5">
            <dt className="text-sm text-strong">پیامک</dt>
            <dd className="mt-2 text-sm text-body">
              {user.phoneNumberVerified && user.phoneNumber ? (
                <>
                  <span dir="ltr">{user.phoneNumber}</span> <span className="text-ok">تأیید شده</span>
                </>
              ) : (
                <LinkPhone defaultPhone={user.phone ?? ''} noteFa={isDemo() ? cannotTextFa() : null} />
              )}
            </dd>
          </div>
          {(googleLinked || googleEnabled()) && (
            <div className="py-5">
              <dt className="text-sm text-strong">گوگل</dt>
              <dd className="mt-2 text-sm text-body">
                {googleLinked ? <span className="text-ok">وصله</span> : <LinkGoogle />}
              </dd>
            </div>
          )}
        </dl>
      </section>
    </div>
  )
}
