'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { useCart } from '@/context/CartContext'
import { tooFew } from '@/lib/cart-view'
import { formatToman, toPersianDigits } from '@/lib/format'
import { Button, ButtonLink } from '@/components/ui/Button'

/**
 * Slide-in cart. Traps focus while open, closes on Escape, and returns focus to
 * the page behind it — the same contract a dialog owes anyone on a keyboard.
 */
export function CartDrawer() {
  const { lines, count, subtotalToman, isOpen, close, setQuantity, remove } = useCart()
  const few = tooFew(lines)
  const panelRef = useRef<HTMLDivElement>(null)
  const previouslyFocused = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!isOpen) return

    previouslyFocused.current = document.activeElement as HTMLElement
    const panel = panelRef.current
    panel?.querySelector<HTMLElement>('button, a, input')?.focus()

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        close()
        return
      }
      if (e.key !== 'Tab' || !panel) return

      const focusable = panel.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled])',
      )
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]

      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      previouslyFocused.current?.focus()
    }
  }, [isOpen, close])

  return (
    <div
      className={`fixed inset-0 z-50 transition-opacity duration-300 starting:opacity-0 ${
        isOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
      }`}
      aria-hidden={!isOpen}
    >
      <button
        type="button"
        className="absolute inset-0 h-full w-full bg-plum/60"
        onClick={close}
        tabIndex={isOpen ? 0 : -1}
        aria-label="بستن سبد خرید"
      />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal={isOpen}
        aria-label="سبد خرید"
        className={`absolute inset-y-0 end-0 flex w-full max-w-md flex-col bg-page shadow-2xl transition-transform duration-400 ease-out starting:translate-x-full rtl:starting:-translate-x-full ${
          isOpen ? 'translate-x-0' : 'translate-x-full rtl:-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="font-display text-lg text-strong">
            سبد خرید {count > 0 && <span className="text-brand">({toPersianDigits(count)})</span>}
          </h2>
          <button
            type="button"
            onClick={close}
            className="inline-flex min-h-11 min-w-11 items-center justify-center text-body transition-colors hover:text-strong"
            aria-label="بستن سبد خرید"
            tabIndex={isOpen ? 0 : -1}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {lines.length === 0 ? (
          /* An empty screen is an invitation to act, not a shrug. */
          <div className="flex flex-1 flex-col items-center justify-center gap-5 px-8 text-center">
            <p className="text-base text-body">هنوز چیزی انتخاب نکردی.</p>
            <p className="text-sm text-soft">
              کریستال‌ها رو ببین، یا اگر چیز خاصی توی ذهنته سفارش اختصاصی بده.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <ButtonLink href="/products" onClick={close} tabIndex={isOpen ? 0 : -1}>
                دیدن محصولات
              </ButtonLink>
              <ButtonLink
                href="/custom-order"
                variant="secondary"
                onClick={close}
                tabIndex={isOpen ? 0 : -1}
              >
                سفارش اختصاصی
              </ButtonLink>
            </div>
          </div>
        ) : (
          <>
            <ul className="flex-1 divide-y divide-line overflow-y-auto px-5">
              {lines.map((line) => (
                <li key={line.key} className="flex gap-4 py-4">
                  <Link
                    href={`/product/${line.productSlug}`}
                    onClick={close}
                    tabIndex={isOpen ? 0 : -1}
                    className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-surface"
                  >
                    {line.imageUrl && (
                      <Image
                        src={line.imageUrl}
                        alt={line.productNameFa}
                        fill
                        sizes="80px"
                        className="object-contain p-1.5"
                      />
                    )}
                  </Link>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-strong">{line.productNameFa}</p>
                    {line.options && (
                      <p className="mt-0.5 text-2xs text-soft">
                        {Object.entries(line.options)
                          .map(([label, value]) => `${label}: ${value}`)
                          .join('، ')}
                      </p>
                    )}
                    <p className="mt-1 text-sm text-brand">{formatToman(line.lineTotalToman)}</p>

                    <div className="mt-2 flex items-center gap-2">
                      <div className="flex items-center rounded-full border border-edge">
                        <button
                          type="button"
                          onClick={() => setQuantity(line.key, line.quantity - 1)}
                          className="inline-flex size-11 items-center justify-center text-body transition-colors hover:text-strong"
                          aria-label={`کم کردن تعداد ${line.productNameFa}`}
                          tabIndex={isOpen ? 0 : -1}
                        >
                          −
                        </button>
                        <span className="min-w-8 text-center text-sm text-strong" aria-live="polite">
                          {toPersianDigits(line.quantity)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setQuantity(line.key, line.quantity + 1)}
                          className="inline-flex size-11 items-center justify-center text-body transition-colors hover:text-strong"
                          aria-label={`اضافه کردن تعداد ${line.productNameFa}`}
                          tabIndex={isOpen ? 0 : -1}
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => remove(line.key)}
                        className="inline-flex min-h-11 items-center px-2 text-2xs text-soft underline underline-offset-4 transition-colors hover:text-danger"
                        tabIndex={isOpen ? 0 : -1}
                      >
                        حذف
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <div className="border-t border-line px-5 py-5">
              <div className="flex items-baseline justify-between">
                <span className="text-sm text-body">جمع کل</span>
                <span className="font-display text-xl text-brand">{formatToman(subtotalToman)}</span>
              </div>
              <p className="mt-1 text-2xs text-soft">هزینه ارسال جداگانه هماهنگ می‌شه.</p>
              <div className="mt-4 grid gap-2">
                {few ? (
                  <p role="alert" className="text-sm leading-loose text-danger">
                    {few}
                  </p>
                ) : (
                  <ButtonLink href="/checkout" variant="buy" size="lg" onClick={close} tabIndex={isOpen ? 0 : -1}>
                    ادامه‌ی سفارش
                  </ButtonLink>
                )}
                <Button variant="ghost" onClick={close} tabIndex={isOpen ? 0 : -1}>
                  ادامه‌ی خرید
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
