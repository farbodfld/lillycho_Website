import { requireAdmin } from '@/lib/auth/dal'
import { db } from '@/lib/db'
import { getListHeading } from '@/lib/settings'
import { BestSellerList, ListHeadingForm, OccasionForm } from '@/components/admin/HomeForms'

export const dynamic = 'force-dynamic'

export default async function AdminHome() {
  await requireAdmin()

  const [products, heading, occasions] = await Promise.all([
    db.product.findMany({
      orderBy: [{ category: { sortOrder: 'asc' } }, { sortOrder: 'asc' }],
      select: {
        id: true,
        nameFa: true,
        isActive: true,
        bestSellerRank: true,
        variants: { where: { isActive: true, stock: { gt: 0 } }, select: { id: true }, take: 1 },
      },
    }),
    getListHeading(),
    db.occasion.findMany({ orderBy: [{ sortOrder: 'asc' }, { nameFa: 'asc' }] }),
  ])
  const choices = products.map(({ id, nameFa, isActive, variants }) => ({
    id,
    nameFa,
    onSale: isActive && variants.length > 0,
  }))
  const best = products
    .filter((product) => product.bestSellerRank !== null)
    .sort((a, b) => a.bestSellerRank! - b.bestSellerRank!)
    .map((product) => product.id)

  return (
    <div className="space-y-14">
      <section aria-labelledby="best-heading">
        <h2 id="best-heading" className="font-display text-xl text-strong">
          محصول‌های منتخب
        </h2>
        <p className="mt-2 max-w-xl text-sm">
          به همین ترتیب توی صفحه‌ی اصلی میان. محصولی که ناموجود بشه خودش پنهان می‌شه و وقتی موجود شد برمی‌گرده.
        </p>
        <ListHeadingForm heading={heading} />
        <BestSellerList best={best} products={choices} />
      </section>

      <section aria-labelledby="occasions-heading">
        <h2 id="occasions-heading" className="font-display text-xl text-strong">
          هدیه برای هر مناسبت
        </h2>
        <p className="mt-2 max-w-xl text-sm">
          برای هر مناسبت یه هدیه پیشنهاد بده. مناسبتی که هدیه‌ش ناموجود باشه نشون داده نمی‌شه.
        </p>
        <ul className="mt-5 space-y-4">
          {occasions.map((occasion) => (
            <li key={occasion.id}>
              <OccasionForm occasion={occasion} products={choices} />
            </li>
          ))}
        </ul>
        <h3 className="mt-8 font-bold text-strong">مناسبت تازه</h3>
        <div className="mt-3">
          <OccasionForm key={occasions.length} products={choices} nextOrder={occasions.length + 1} />
        </div>
      </section>
    </div>
  )
}
