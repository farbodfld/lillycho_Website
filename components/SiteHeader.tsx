'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { site } from '@/data/site'
import { useCart } from '@/context/CartContext'
import { useSession } from '@/lib/auth-client'
import { toPersianDigits } from '@/lib/format'
import { cn } from '@/lib/cn'
import { usePastHero } from '@/lib/usePastHero'

interface MenuItem {
  href: string
  labelFa: string
  isCategory?: boolean
}

/** How many categories fit beside the rest of the menu. The phone menu has them all. */
const WIDE_CATEGORIES = 3

/**
 * Site header.
 *
 * On a page with the film it floats over it, transparent until the film is
 * behind you. Everywhere else it holds its own space and is opaque from the
 * start. CSS tells the two apart by whether the page contains the film: the
 * pathname is not reliable in the first HTML, because a page the host
 * regenerates is rendered as `/index` rather than `/`. So the markup is the same
 * on every page.
 */
export function SiteHeader({ menu }: { menu: MenuItem[] }) {
  const pathname = usePathname()
  // The menu belongs to the route it was opened on. Deriving it that way closes
  // it on navigation without an effect that fights the render.
  const [menuOpenFor, setMenuOpenFor] = useState<string | null>(null)
  const menuOpen = menuOpenFor === pathname
  const { count, open, ready } = useCart()
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const pastHero = usePastHero(0.9)
  const account = useAccountLink()

  // Escape closes the mobile menu and returns focus to the control that opened it.
  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setMenuOpenFor(null)
      menuButtonRef.current?.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [menuOpen])

  const cartLabel = ready && count > 0 ? `سبد خرید، ${toPersianDigits(count)} مورد` : 'سبد خرید'

  return (
    <div className="site-header sticky inset-x-0 top-0 z-40" data-past={pastHero || undefined}>
      <header className="on-dark">
        <div className="wrap grid grid-cols-[5.5rem_1fr_5.5rem] items-center py-2.5 xl:flex xl:gap-8 xl:py-3">
          <div className="flex xl:hidden">
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMenuOpenFor((open) => (open === pathname ? null : pathname))}
              className={ICON_BUTTON}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav"
              aria-label={menuOpen ? 'بستن منو' : 'باز کردن منو'}
            >
              <Icon path={menuOpen ? 'm6 6 12 12M18 6 6 18' : 'M4 7h16M4 12h16M4 17h10'} />
            </button>
            <SearchLink />
          </div>

          <Link
            href="/"
            className="inline-flex min-h-11 items-center justify-self-center transition-opacity hover:opacity-85"
            aria-label={`${site.nameLatin} — ${site.nameFa}، صفحه اصلی`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- a small vector needs no optimiser */}
            <img src="/brand/wordmark-white.svg" alt="" width={496} height={175} className="h-auto w-[7.25rem] xl:w-[9.375rem]" />
          </Link>

          <nav aria-label="اصلی" className="hidden flex-1 xl:block">
            <ul className="flex items-center gap-1.5">
              {menu.filter((item, i) => !item.isCategory || i < WIDE_CATEGORIES).map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={pathname === item.href ? 'page' : undefined}
                    className="inline-flex min-h-11 items-center px-3 text-[1rem] whitespace-nowrap font-semibold text-white transition-colors hover:text-gold aria-[current]:text-gold"
                  >
                    {item.labelFa}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="flex items-center justify-end gap-1.5">
            <SearchLink className="hidden xl:inline-flex" />
            <Link
              href={account.href}
              aria-current={pathname.startsWith(account.href) ? 'page' : undefined}
              aria-label={account.labelFa}
              title={account.labelFa}
              className={cn(ICON_BUTTON, 'hidden xl:inline-flex')}
            >
              <Icon path="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0" />
            </Link>
            <button
              type="button"
              onClick={open}
              className={cn(ICON_BUTTON, 'relative xl:w-auto xl:gap-2 xl:rounded-full xl:border xl:border-white xl:px-4 xl:text-sm xl:font-semibold')}
              aria-label={cartLabel}
            >
              <span className="xl:hidden">
                <Icon path="M5.5 8h13l-1 12h-11zM9 8a3 3 0 0 1 6 0" />
              </span>
              <span className="hidden xl:inline">سبد خرید</span>
              {ready && count > 0 && (
                <span
                  aria-hidden
                  className="absolute end-0 top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-gold px-1 text-2xs leading-none font-bold text-plum xl:static"
                >
                  {toPersianDigits(count)}
                </span>
              )}
            </button>
          </div>
        </div>

        <nav id="mobile-nav" aria-label="اصلی، موبایل" hidden={!menuOpen} className="border-t border-line bg-plum xl:hidden">
          <ul className="wrap py-2">
            {[...menu, { href: '/contact', labelFa: 'تماس با ما' }, account].map((item) => (
              <li key={item.href} className="border-b border-line last:border-0">
                <Link
                  href={item.href}
                  onClick={() => setMenuOpenFor(null)}
                  className="flex min-h-12 items-center text-base font-semibold text-white hover:text-gold"
                >
                  {item.labelFa}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </header>
    </div>
  )
}

const ICON_BUTTON =
  'inline-flex size-11 items-center justify-center text-white transition-colors hover:text-gold'

/** Leads to the search field, and puts the cursor in it when it is already there. */
function SearchLink({ className }: { className?: string }) {
  return (
    <Link
      href="/products#search"
      onClick={() => document.getElementById('search')?.focus()}
      aria-label="جستجو"
      className={cn(ICON_BUTTON, className)}
    >
      <Icon path="M11 17.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM16 16l4.5 4.5" />
    </Link>
  )
}

function Icon({ path }: { path: string }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
      <path d={path} />
    </svg>
  )
}

/**
 * Where the person icon goes. Read on the client so every page can stay
 * prerendered: signed out it is the way in (signing in with Google for the
 * first time *is* creating the account), signed in it is the account.
 */
function useAccountLink() {
  const { data } = useSession()
  const role = data?.user?.role
  if (role === 'owner' || role === 'admin') return { href: '/admin', labelFa: 'پنل مدیریت' }
  if (data?.user) return { href: '/account', labelFa: 'حساب من' }
  return { href: '/sign-in', labelFa: 'ورود / ثبت‌نام' }
}
