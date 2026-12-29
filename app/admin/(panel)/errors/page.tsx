import { requireAdmin } from '@/lib/auth/dal'
import { db } from '@/lib/db'
import { formatNumber, formatTehran } from '@/lib/format'

export const dynamic = 'force-dynamic'

const TAKE = 50
const when = (date: Date) => formatTehran(date, { dateStyle: 'medium', timeStyle: 'short' })

export default async function AdminErrorsPage() {
  await requireAdmin()
  const errors = await db.errorLog.findMany({ orderBy: { lastAt: 'desc' }, take: TAKE })

  return (
    <section aria-labelledby="errors-heading">
      <h2 id="errors-heading" className="font-display text-xl text-strong">
        خطاهای سایت
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-loose">
        هر وقت چیزی توی سایت درست کار نکنه، اینجا نوشته می‌شه. متن فنیه و برای کسیه که سایت رو نگه می‌داره: اگه خطایی چند بار
        تکرار شد، از این صفحه عکس بگیر و براش بفرست. اطلاعات مشتری توش نیست و بعد از ۹۰ روز پاک می‌شه.
      </p>
      {errors.length === 0 ? (
        <p className="mt-8 border-y border-line py-12 text-center">خطایی ثبت نشده.</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {errors.map((error) => (
            <li key={error.id} className="rounded-2xl border border-line bg-surface p-4">
              <p className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
                <strong className="text-strong">{formatNumber(error.count)} بار</strong>
                <span className="text-2xs text-soft">آخرین بار: {when(error.lastAt)}</span>
              </p>
              <p dir="ltr" className="mt-2 text-start text-xs break-words text-brand">{error.place}</p>
              <p dir="ltr" className="mt-1 text-start text-xs leading-relaxed break-words">{error.message}</p>
              {error.count > 1 && <p className="mt-2 text-2xs text-soft">اولین بار: {when(error.firstAt)}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
