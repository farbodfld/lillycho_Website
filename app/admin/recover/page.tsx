import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { isDemo } from '@/lib/app-env'
import { getStaff } from '@/lib/auth/dal'
import { RecoverForm } from '@/components/admin/StaffForms'

export const metadata: Metadata = { title: 'رمز فراموش‌شده', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

/** For staff who cannot sign in. Only the demo has it. */
export default async function RecoverPage() {
  if (!isDemo()) notFound()
  if (await getStaff()) redirect('/admin')

  return (
    <div className="grid min-h-[70svh] place-items-center px-6 py-14 sm:px-10">
      <div className="w-full max-w-sm">
        <h1 className="font-display text-center text-2xl text-strong">رمزت رو یادت رفته؟</h1>

        <h2 className="mt-8 font-bold text-strong">اگه مدیر هستی</h2>
        <p className="mt-1 text-sm leading-loose text-body">
          به مدیر اصلی بگو. از بخش «مدیرها و رمز» توی پنل برات رمز تازه می‌ذاره.
        </p>

        <h2 className="mt-8 font-bold text-strong">اگه مدیر اصلی هستی</h2>
        <p className="mt-1 mb-6 text-sm leading-loose text-body">
          نام کاربریت رو بنویس تا یه رمز تازه بگیری. رمز قبلی از کار میفته و حسابت از همه‌ی دستگاه‌ها خارج می‌شه.
        </p>
        <RecoverForm />

        <Link href="/admin/login" className="mt-6 flex min-h-11 items-center justify-center text-sm text-brand underline underline-offset-4">
          برگشت به ورود
        </Link>
      </div>
    </div>
  )
}
