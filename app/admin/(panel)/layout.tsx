import type { Metadata } from 'next'
import Link from 'next/link'
import { requireAdmin } from '@/lib/auth/dal'
import { SignOutButton } from '@/components/auth/SignOutButton'

export const metadata: Metadata = { title: 'پنل مدیریت', robots: { index: false, follow: false } }

const NAV = [
  { href: '/admin', labelFa: 'داشبورد' },
  { href: '/admin/products', labelFa: 'محصولات' },
  { href: '/admin/home', labelFa: 'صفحه‌ی اصلی' },
  { href: '/admin/orders', labelFa: 'سفارش‌ها' },
  { href: '/admin/custom-orders', labelFa: 'سفارش‌های اختصاصی' },
  { href: '/admin/messages', labelFa: 'پیام‌های ارسال‌شده' },
  { href: '/admin/coupons', labelFa: 'کدهای تخفیف' },
  { href: '/admin/shipping', labelFa: 'روش‌های ارسال' },
  { href: '/admin/settings', labelFa: 'تنظیمات' },
  { href: '/admin/admins', labelFa: 'مدیرها و رمز' },
] as const

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Anyone who is not signed in as staff goes to /admin/login, before anything
  // renders. That page lives outside this (panel) group, so it is not caught
  // by this check itself.
  const admin = await requireAdmin()

  return (
    <div className="min-h-svh px-4 pt-10 pb-24 sm:px-10">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-wrap items-baseline justify-between gap-4 border-b border-line pb-5">
          <h1 className="font-display text-2xl text-strong">پنل مدیریت لی‌لی‌چو</h1>
          <div className="flex items-center gap-4">
            <p className="text-2xs text-soft">
              {admin.name} · <span dir="ltr">{admin.username}</span>
            </p>
            <SignOutButton redirectTo="/admin/login" />
          </div>
        </header>

        <div className="mt-8 grid gap-10 lg:grid-cols-[180px_1fr]">
          <nav aria-label="بخش‌های پنل">
            <ul className="flex flex-wrap gap-1 lg:flex-col">
              {NAV.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="inline-flex min-h-11 w-full items-center px-3 text-sm text-body transition-colors hover:text-strong"
                  >
                    {item.labelFa}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="min-w-0">{children}</div>
        </div>
      </div>
    </div>
  )
}
