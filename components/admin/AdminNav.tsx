'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/cn'

const NAV = [
  { href: '/admin', labelFa: 'داشبورد' },
  { href: '/admin/orders', labelFa: 'سفارش‌ها' },
  { href: '/admin/products', labelFa: 'محصولات' },
  { href: '/admin/categories', labelFa: 'دسته‌ها' },
  { href: '/admin/home', labelFa: 'صفحه‌ی اصلی' },
  { href: '/admin/custom-orders', labelFa: 'سفارش‌های اختصاصی' },
  { href: '/admin/messages', labelFa: 'پیام‌های ارسال‌شده' },
  { href: '/admin/coupons', labelFa: 'کدهای تخفیف' },
  { href: '/admin/shipping', labelFa: 'روش‌های ارسال' },
  { href: '/admin/settings', labelFa: 'تنظیمات' },
  { href: '/admin/admins', labelFa: 'مدیرها و رمز' },
  { href: '/admin/stats', labelFa: 'آمار' },
  { href: '/admin/errors', labelFa: 'خطاهای سایت' },
] as const

/** What the shop is run with every day: always under the thumb on a phone. */
const DAILY = 3

/**
 * The panel's menu: a bar at the bottom of a phone, a column beside the page on
 * a wide screen. `waiting` is how many receipts nobody has looked at yet.
 */
export function AdminNav({ waiting }: { waiting: number }) {
  const pathname = usePathname()
  // Open for the page it was opened on, so following a link closes it.
  const [openFor, setOpenFor] = useState<string | null>(null)
  const open = openFor === pathname

  const isHere = (href: string) => (href === '/admin' ? pathname === href : pathname.startsWith(href))
  const badge = (href: string) =>
    href === '/admin/orders' && waiting > 0 ? (
      <span className="grid h-5 min-w-5 place-items-center rounded-full bg-gold px-1 text-2xs leading-none font-bold text-plum">
        {formatNumber(waiting)}
        <span className="sr-only"> رسید در انتظار بررسی</span>
      </span>
    ) : null

  return (
    <>
      <nav aria-label="بخش‌های پنل" className="hidden lg:block">
        <ul className="sticky top-24 space-y-1">
          {NAV.map(({ href, labelFa }) => (
            <li key={href}>
              <Link
                href={href}
                aria-current={isHere(href) ? 'page' : undefined}
                className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm text-body transition-colors hover:text-strong aria-[current]:bg-line/60 aria-[current]:font-bold aria-[current]:text-strong"
              >
                {labelFa}
                {badge(href)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <nav
        aria-label="بخش‌های پنل، موبایل"
        className="admin-bar fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <ul id="admin-more" hidden={!open} className="grid grid-cols-2 gap-x-3 border-b border-line px-4 py-2">
          {NAV.slice(DAILY).map(({ href, labelFa }) => (
            <li key={href}>
              <Link
                href={href}
                onClick={() => setOpenFor(null)}
                aria-current={isHere(href) ? 'page' : undefined}
                className="flex min-h-12 items-center text-sm text-strong aria-[current]:font-bold aria-[current]:text-brand"
              >
                {labelFa}
              </Link>
            </li>
          ))}
        </ul>
        <ul className="grid grid-cols-4">
          {NAV.slice(0, DAILY).map(({ href, labelFa }) => (
            <li key={href}>
              <Link href={href} aria-current={isHere(href) ? 'page' : undefined} className={BAR_ITEM}>
                {labelFa}
                {badge(href)}
              </Link>
            </li>
          ))}
          <li>
            <button
              type="button"
              aria-expanded={open}
              aria-controls="admin-more"
              onClick={() => setOpenFor(open ? null : pathname)}
              className={cn(BAR_ITEM, 'w-full', !NAV.slice(0, DAILY).some(({ href }) => isHere(href)) && 'font-bold text-brand')}
            >
              {open ? 'بستن' : 'بیشتر'}
            </button>
          </li>
        </ul>
      </nav>
    </>
  )
}

const BAR_ITEM =
  'flex min-h-14 items-center justify-center gap-1.5 text-sm text-body aria-[current]:font-bold aria-[current]:text-brand'
