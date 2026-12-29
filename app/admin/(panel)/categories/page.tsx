import { requireAdmin } from '@/lib/auth/dal'
import { db } from '@/lib/db'
import { CategoryCard, CategoryForm } from '@/components/admin/CategoryForms'
import { CARD } from '@/components/admin/styles'

export const dynamic = 'force-dynamic'

export default async function AdminCategories() {
  await requireAdmin()
  const categories = await db.category.findMany({
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    include: { _count: { select: { products: true } } },
  })

  return (
    <section aria-labelledby="categories-heading">
      <h2 id="categories-heading" className="font-display text-xl text-strong">
        دسته‌ها
      </h2>
      <p className="mt-2 max-w-xl text-sm text-body">
        به همین ترتیب توی منو و فهرست محصول‌ها میان. دسته‌ای که پنهان باشه، محصول‌هاش هم توی فروشگاه نیستن.
        دسته‌ی بدون محصول توی منو نمیاد.
      </p>

      <ul className="mt-5 grid max-w-3xl gap-3">
        {categories.map((category, index) => (
          <li key={category.id} className={CARD}>
            <CategoryCard
              category={{
                id: category.id,
                slug: category.slug,
                nameFa: category.nameFa,
                leadFa: category.leadFa ?? '',
                isActive: category.isActive,
                products: category._count.products,
              }}
              index={index}
              count={categories.length}
            />
          </li>
        ))}
      </ul>

      <h3 className="mt-8 font-bold text-strong">دسته‌ی تازه</h3>
      <div className={`${CARD} mt-3 max-w-3xl`}>
        <CategoryForm key={categories.length} />
      </div>
    </section>
  )
}
