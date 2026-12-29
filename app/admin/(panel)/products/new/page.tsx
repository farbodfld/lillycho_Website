import Link from 'next/link'
import { requireAdmin } from '@/lib/auth/dal'
import { db } from '@/lib/db'
import { NewProductForm } from '@/components/admin/NewProductForm'

export const dynamic = 'force-dynamic'

export default async function AdminNewProduct() {
  await requireAdmin()
  const categories = await db.category.findMany({ orderBy: { sortOrder: 'asc' }, select: { id: true, nameFa: true } })

  return (
    <section aria-labelledby="new-heading">
      <Link href="/admin/products" className="inline-flex min-h-11 items-center text-sm text-body underline underline-offset-4">
        → همه‌ی محصولات
      </Link>
      <h2 id="new-heading" className="mt-2 font-display text-xl text-strong">
        محصول تازه
      </h2>
      <p className="mt-2 max-w-xl text-sm text-body">
        اول پنهان ساخته می‌شه. بعد عکس و توضیح و مدل‌ها رو اضافه کن و وقتی آماده بود نمایشش رو روشن کن.
      </p>
      <NewProductForm categories={categories} />
    </section>
  )
}
