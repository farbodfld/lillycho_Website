'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { nav, site, copy } from '@/data/site'
import { useCart } from '@/context/CartContext'
import { useSession } from '@/lib/auth-client'
import { toPersianDigits } from '@/lib/format'
import { cn } from '@/lib/cn'

/**
 * Site header.
 *
 * On the home page it starts transparent over the hero and only takes on a
 * ground once you have scrolled past it, so nothing sits on top of the film at
 * first paint. Everywhere else it is opaque from the start.
 */
export function SiteHeader() {
  const pathname = usePathname()
  const isHome = pathname === '/'
  // The menu belongs to the route it was opened on. Deriving it that way closes
  // it on navigation without an effect that fights the render.
  const [menuOpenFor, setMenuOpenFor] = useState<string | null>(null)
  const menuOpen = menuOpenFor === pathname
  const { count, open, ready } = useCart()
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const pastHero = usePastHero()
  const account = useAccountLink()

  // Off the home page there is no hero to sit over, so the ground is always on.
  const scrolled = !isHome || pastHero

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

  return (
    /* On the home page the header floats over the film rather than sitting
       above it, so the hero starts at the very top of the page and nothing
       chops into the first impression. Everywhere else it holds its own space
       in the flow and sticks as you scroll. */
    <div className={cn('top-0 z-40', isHome ? 'fixed inset-x-0' : 'sticky')}>
      <p
        className={cn(
          'px-4 py-2 text-center text-2xs transition-colors duration-500',
          isHome && !scrolled ? 'bg-ink/35 text-blush backdrop-blur-sm' : 'bg-plum text-mauve',
        )}
      >
        {copy.shippingBanner}
      </p>

      <header
        className={cn(
          'transition-colors duration-500',
          scrolled ? 'bg-ink/92 backdrop-blur-sm' : 'bg-transparent',
        )}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link
            href="/"
            className="font-latin inline-flex min-h-11 items-center text-2xl text-cream transition-opacity hover:opacity-80"
            aria-label={`${site.nameLatin} — ${site.nameFa}، صفحه اصلی`}
          >
            {site.nameLatin}
          </Link>

          <nav aria-label="اصلی" className="hidden lg:block">
            <ul className="flex items-center gap-1">
              {nav.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`)
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'inline-flex min-h-11 items-center px-3 text-sm transition-colors',
                        active ? 'text-gold' : 'text-mauve hover:text-cream',
                      )}
                    >
                      {item.labelFa}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </nav>

          <div className="flex items-center gap-1">
            <Link
              href={account.href}
              aria-current={pathname.startsWith(account.href) ? 'page' : undefined}
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 px-2 text-sm text-mauve transition-colors hover:text-cream"
            >
              <PersonIcon />
              {/* Icon only on a phone, where the header has no room for words;
                  the text stays available to screen readers. */}
              <span className="sr-only sm:not-sr-only">{account.labelFa}</span>
            </Link>

            <button
              type="button"
              onClick={open}
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 px-2 text-sm text-mauve transition-colors hover:text-cream"
              aria-label={
                ready && count > 0 ? `سبد خرید، ${toPersianDigits(count)} مورد` : 'سبد خرید'
              }
            >
              <CartIcon />
              {ready && count > 0 && (
                <span className="min-w-5 bg-gold px-1 text-2xs font-semibold text-ink" aria-hidden>
                  {toPersianDigits(count)}
                </span>
              )}
            </button>

            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMenuOpenFor((open) => (open === pathname ? null : pathname))}
              className="inline-flex min-h-11 min-w-11 items-center justify-center text-mauve transition-colors hover:text-cream lg:hidden"
              aria-expanded={menuOpen}
              aria-controls="mobile-nav"
              aria-label={menuOpen ? 'بستن منو' : 'باز کردن منو'}
            >
              <MenuIcon open={menuOpen} />
            </button>
          </div>
        </div>

        <nav
          id="mobile-nav"
          aria-label="اصلی، موبایل"
          hidden={!menuOpen}
          className="border-t border-lilac/15 bg-ink/97 lg:hidden"
        >
          <ul className="mx-auto max-w-7xl px-4 py-2 sm:px-6">
            {nav.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="flex min-h-12 items-center border-b border-lilac/10 text-base text-mauve transition-colors hover:text-cream"
                >
                  {item.labelFa}
                </Link>
              </li>
            ))}
            <li>
              <Link
                href={account.href}
                className="flex min-h-12 items-center text-base text-gold transition-colors hover:text-cream"
              >
                {account.labelFa}
              </Link>
            </li>
          </ul>
        </nav>
      </header>
    </div>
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

/**
 * Whether the reader has scrolled past the hero. Scroll position is an external
 * store, so it is subscribed to rather than mirrored into state on every frame.
 */
function usePastHero(): boolean {
  const subscribe = useCallback((onChange: () => void) => {
    window.addEventListener('scroll', onChange, { passive: true })
    window.addEventListener('resize', onChange)
    return () => {
      window.removeEventListener('scroll', onChange)
      window.removeEventListener('resize', onChange)
    }
  }, [])

  return useSyncExternalStore(
    subscribe,
    () => window.scrollY > window.innerHeight * 0.6,
    () => false,
  )
}

function CartIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden focusable="false">
      <path
        d="M6 7h12l-1 12H7L6 7Zm3 0a3 3 0 0 1 6 0"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function MenuIcon({ open }: { open: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden focusable="false">
      {open ? (
        <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      ) : (
        <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      )}
    </svg>
  )
}

function PersonIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden focusable="false">
      <path
        d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
