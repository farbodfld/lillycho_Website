import type { Metadata } from 'next'
import { requireAdmin } from '@/lib/auth/dal'
import { db } from '@/lib/db'
import { AdminNav } from '@/components/admin/AdminNav'
import { SignOutButton } from '@/components/auth/SignOutButton'

export const metadata: Metadata = { title: 'پنل مدیریت', robots: { index: false, follow: false } }

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Anyone who is not signed in as staff goes to /admin/login, before anything
  // renders. That page lives outside this (panel) group, so it is not caught
  // by this check itself.
  const admin = await requireAdmin()
  const waiting = await db.order.count({ where: { status: 'PAYMENT_REVIEW' } })

  return (
    <div className="min-h-svh px-4 pt-4 pb-10 sm:px-10 lg:pt-10">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-wrap items-center justify-between gap-x-4 border-b border-line pb-2 lg:pb-5">
          <h1 className="font-display text-lg text-strong lg:text-2xl">پنل مدیریت لی‌لی‌چو</h1>
          <div className="flex items-center gap-4">
            <p className="text-2xs text-soft">
              <span className="max-sm:hidden">{admin.name} · </span>
              <span dir="ltr">{admin.username}</span>
            </p>
            <SignOutButton redirectTo="/admin/login" />
          </div>
        </header>

        <div className="mt-6 grid gap-10 lg:mt-8 lg:grid-cols-[180px_1fr]">
          <AdminNav waiting={waiting} />
          <div className="min-w-0">{children}</div>
        </div>
      </div>
    </div>
  )
}
