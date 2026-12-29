import Link from 'next/link'
import { formatNumber } from '@/lib/format'

const STEP_LINK =
  'inline-flex min-h-11 items-center rounded-full border border-edge px-5 text-sm font-semibold text-strong hover:bg-line/60'

/** Which page of a list this is, and the way to the ones beside it. */
export function Pager({ page, pages, hrefFor }: { page: number; pages: number; hrefFor: (page: number) => string }) {
  if (pages < 2) return null
  return (
    <nav aria-label="صفحه‌ها" className="mt-6 flex flex-wrap items-center justify-between gap-3">
      {page > 1 ? (
        <Link href={hrefFor(page - 1)} rel="prev" className={STEP_LINK}>
          جدیدترها
        </Link>
      ) : (
        <span />
      )}
      <p className="text-sm text-body">
        صفحه‌ی {formatNumber(page)} از {formatNumber(pages)}
      </p>
      {page < pages ? (
        <Link href={hrefFor(page + 1)} rel="next" className={STEP_LINK}>
          قدیمی‌ترها
        </Link>
      ) : (
        <span />
      )}
    </nav>
  )
}
