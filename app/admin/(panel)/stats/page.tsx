import Link from 'next/link'
import { isDemo } from '@/lib/app-env'
import { requireAdmin } from '@/lib/auth/dal'
import { readCounts } from '@/lib/counts'
import { db } from '@/lib/db'
import { formatNumber } from '@/lib/format'

export const dynamic = 'force-dynamic'

const PERIODS = [7, 30] as const
const ROWS = [
  { key: 'views', labelFa: 'دیدن صفحه‌ی محصول' },
  { key: 'adds', labelFa: 'اضافه کردن به سبد' },
  { key: 'checkouts', labelFa: 'رسیدن به صفحه‌ی ثبت سفارش' },
  { key: 'paid', labelFa: 'سفارش پرداخت‌شده' },
] as const

export default async function AdminStatsPage() {
  await requireAdmin()
  const [week, month] = await Promise.all(PERIODS.map(readCounts))
  const names = new Map(
    (await db.product.findMany({ where: { slug: { in: month.products.map((row) => row.slug) } }, select: { slug: true, nameFa: true } })).map(
      (row) => [row.slug, row.nameFa],
    ),
  )

  return (
    <section aria-labelledby="stats-heading">
      <h2 id="stats-heading" className="font-display text-xl text-strong">
        آمار
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-loose">
        فقط تعداد رو می‌شمریم، نه اینکه کی بوده. بازدید خود مدیرها حساب نمی‌شه.
        {isDemo() && ' توی نسخه‌ی نمایشی، پرداخت‌های آزمایشی هم حساب شدن.'}
      </p>

      <table className="mt-6 w-full max-w-2xl text-sm">
        <thead>
          <tr className="border-b border-line text-soft">
            <th scope="col" className="py-3 text-start font-normal">تعداد</th>
            {PERIODS.map((days) => (
              <th key={days} scope="col" className="py-3 text-end font-normal">{formatNumber(days)} روز</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map(({ key, labelFa }) => (
            <tr key={key} className="border-b border-line">
              <th scope="row" className="py-3 text-start font-normal">{labelFa}</th>
              {[week, month].map((counts, i) => (
                <td key={PERIODS[i]} className="py-3 text-end font-bold text-strong">{formatNumber(counts[key])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      <h3 className="mt-10 font-display text-lg text-strong">پربازدیدها در ۳۰ روز</h3>
      {month.products.length === 0 ? (
        <p className="mt-3 text-sm">هنوز چیزی شمرده نشده.</p>
      ) : (
        <ol className="mt-2 max-w-2xl">
          {month.products.map((row) => (
            <li key={row.slug} className="flex items-center justify-between gap-4 border-b border-line text-sm">
              {names.has(row.slug) ? (
                <Link href={`/admin/products/${row.slug}`} className="inline-flex min-h-12 items-center text-brand underline underline-offset-4">
                  {names.get(row.slug)}
                </Link>
              ) : (
                <span className="inline-flex min-h-12 items-center">محصول حذف‌شده</span>
              )}
              <span className="shrink-0">
                {formatNumber(row.views)} بازدید، {formatNumber(row.adds)} سبد
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
