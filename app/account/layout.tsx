import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireUser } from '@/lib/auth/dal'
import { realEmail } from '@/lib/account-email'
import { isStaffRole } from '@/lib/staff'
import { SignOutButton } from '@/components/auth/SignOutButton'

export const metadata: Metadata = { title: 'حساب کاربری' }

const TABS = [
  { href: '/account', labelFa: 'پروفایل' },
  { href: '/account/orders', labelFa: 'سفارش‌ها' },
  { href: '/account/addresses', labelFa: 'آدرس‌ها' },
] as const

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  // proxy.ts already bounced signed-out visitors optimistically; this is the
  // check that actually counts.
  const user = await requireUser()
  // Staff accounts are not customer accounts; their home is the panel.
  if (isStaffRole(user.role)) redirect('/admin')

  return (
    <div className="px-6 pt-14 pb-24 sm:px-10">
      <div className="mx-auto max-w-5xl">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl text-cream md:text-4xl">حساب کاربری</h1>
            <p className="mt-2 text-sm text-mauve">{user.name || realEmail(user.email) || user.phone}</p>
          </div>
          <SignOutButton />
        </header>

        <nav aria-label="بخش‌های حساب" className="mt-8 border-b border-lilac/15">
          <ul className="flex flex-wrap gap-1">
            {TABS.map((tab) => (
              <li key={tab.href}>
                <Link
                  href={tab.href}
                  className="inline-flex min-h-11 items-center px-4 text-sm text-mauve transition-colors hover:text-cream"
                >
                  {tab.labelFa}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="mt-10">{children}</div>
      </div>
    </div>
  )
}
