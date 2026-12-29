import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSession, getStaff } from '@/lib/auth/dal'
import { realEmail } from '@/lib/account-email'
import { countStaff } from '@/lib/staff'
import { site } from '@/data/site'
import { OwnerSetupForm, StaffLoginForm } from '@/components/admin/StaffForms'

export const metadata: Metadata = { title: 'ورود مدیر', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

/**
 * The staff door. Username and password — never Google.
 *
 * On a fresh database there is nobody to sign in as, so the same page offers
 * to create the owner account instead. Once any staff account exists that
 * offer is gone for good, and further admins are created inside the panel.
 */
export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<{ recovered?: string }> }) {
  if (await getStaff()) redirect('/admin')
  const [session, { recovered }] = await Promise.all([getSession(), searchParams])

  const firstRun = (await countStaff()) === 0
  const needsCode = Boolean(process.env.ADMIN_SETUP_CODE) || process.env.NODE_ENV === 'production'

  return (
    <div className="grid min-h-[70svh] place-items-center px-6 py-20 sm:px-10">
      <div className="w-full max-w-sm">
        <h1 className="font-display mt-4 text-center text-2xl text-strong">
          {firstRun ? 'ساخت حساب مدیر' : 'ورود به پنل مدیریت'}
        </h1>
        <p className="mt-3 mb-8 text-center text-sm leading-loose text-body">
          {firstRun
            ? 'هنوز هیچ مدیری تعریف نشده. این حساب، مدیر اصلی فروشگاه می‌شه و بعداً از داخل پنل می‌تونی مدیرهای دیگه رو اضافه کنی.'
            : 'با نام کاربری و رمزی که برات تعریف شده وارد شو.'}
        </p>

        {!firstRun && recovered && (
          <p role="status" className="mb-6 text-center text-sm font-bold text-ok">
            رمز تازه ذخیره شد. حالا باهاش وارد شو.
          </p>
        )}
        {firstRun ? <OwnerSetupForm needsCode={needsCode} /> : <StaffLoginForm />}
        {!firstRun && (
          <Link href="/admin/recover" className="mt-4 flex min-h-11 items-center justify-center text-sm text-brand underline underline-offset-4">
            رمزت رو یادت رفته؟
          </Link>
        )}

        {session?.user && !firstRun && (
          <p className="mt-6 text-center text-2xs leading-loose text-soft">
            الان با حساب مشتری{realEmail(session.user.email) && ` (${realEmail(session.user.email)})`} وارد سایت هستی. ورود مدیر جداست و این حساب
            رو عوض می‌کنه.
          </p>
        )}
      </div>
    </div>
  )
}
