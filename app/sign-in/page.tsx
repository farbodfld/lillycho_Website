import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth/dal'
import { SignInPanel } from '@/components/auth/SignInPanel'

export const metadata: Metadata = {
  title: 'ورود',
  description: 'برای ثبت و پیگیری سفارش وارد حساب کاربری‌ات شو.',
}

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>
}) {
  const { next } = await searchParams
  const session = await getSession()

  // Already signed in: there is nothing to do on this page.
  if (session?.user) redirect(safeNext(next))

  return (
    <div className="grid min-h-[70svh] place-items-center px-6 py-20 sm:px-10">
      <SignInPanel next={safeNext(next)} />
    </div>
  )
}

/**
 * Only ever redirect inside this site. An attacker who can put a full URL in
 * `?next=` turns the sign-in page into an open redirect.
 */
function safeNext(next?: string): string {
  if (!next || !next.startsWith('/') || next.startsWith('//')) return '/account'
  return next
}
