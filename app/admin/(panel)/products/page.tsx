import Image from 'next/image'
import Link from 'next/link'
import { requireAdmin } from '@/lib/auth/dal'
import { shownPhoto, TILES } from '@/lib/catalog-types'
import { db } from '@/lib/db'
import { formatNumber, formatPrice } from '@/lib/format'
import { hrefWith } from '@/lib/paging'
import { found, searchIndex } from '@/lib/search'
import { moveProductAction, showProductAction } from '@/app/actions/admin-catalog'
import { MoveButtons, RowAction } from '@/components/admin/parts'
import { CONTROL } from '@/components/admin/styles'
import { Button, ButtonLink } from '@/components/ui/Button'

export const dynamic = 'force-dynamic'

const SHOW = [
  { value: '', labelFa: 'همه‌ی وضعیت‌ها' },
  { value: 'active', labelFa: 'توی فروشگاه' },
  { value: 'hidden', labelFa: 'پنهان' },
  { value: 'soldout', labelFa: 'ناموجود' },
]

export default async function AdminProducts({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; show?: string }>
}) {
  await requireAdmin()
  const { q = '', category = '', show = '' } = await searchParams

  const [categories, all] = await Promise.all([
    db.category.findMany({ orderBy: { sortOrder: 'asc' } }),
    db.product.findMany({
      orderBy: [{ category: { sortOrder: 'asc' } }, { sortOrder: 'asc' }, { id: 'asc' }],
      include: {
        category: { select: { slug: true, nameFa: true, isActive: true } },
        variants: { where: { isActive: true }, select: { priceToman: true, stock: true } },
        images: { orderBy: { sortOrder: 'asc' }, take: 1 },
      },
    }),
  ])
  const stockOf = (product: (typeof all)[number]) => product.variants.reduce((sum, variant) => sum + variant.stock, 0)

  const products = all.filter(
    (product) =>
      (!category || product.category.slug === category) &&
      (!q || found(searchIndex(product.nameFa, ''), q)) &&
      (show !== 'active' || product.isActive) &&
      (show !== 'hidden' || !product.isActive) &&
      (show !== 'soldout' || stockOf(product) <= 0),
  )
  // Moving only makes sense while the whole of one category is on the page.
  const sorting = Boolean(category) && !q && !show

  return (
    <section aria-labelledby="products-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="products-heading" className="font-display text-xl text-strong">
          محصولات
        </h2>
        <ButtonLink href="/admin/products/new">محصول تازه</ButtonLink>
      </div>

      <form className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-[2fr_1fr_1fr_auto]">
        <input type="search" name="q" defaultValue={q} aria-label="جستجوی محصول" placeholder="اسم محصول" className={`${CONTROL} max-lg:col-span-2`} />
        <select name="category" key={`c-${category}`} defaultValue={category} aria-label="دسته" className={CONTROL}>
          <option value="">همه‌ی دسته‌ها</option>
          {categories.map((row) => (
            <option key={row.id} value={row.slug}>
              {row.nameFa}
            </option>
          ))}
        </select>
        <select name="show" key={`s-${show}`} defaultValue={show} aria-label="وضعیت" className={CONTROL}>
          {SHOW.map((row) => (
            <option key={row.value} value={row.value}>
              {row.labelFa}
            </option>
          ))}
        </select>
        <Button type="submit" variant="secondary" className="max-lg:col-span-2 lg:mt-1.5">
          نشون بده
        </Button>
      </form>

      <p className="mt-4 text-sm text-body">
        {formatNumber(products.length)} محصول.{' '}
        {sorting
          ? 'با فلش‌ها ترتیب نمایش توی فروشگاه رو عوض کن.'
          : 'برای عوض کردن ترتیب، فقط یه دسته رو انتخاب کن.'}
      </p>

      <ul className="mt-3 grid gap-3 xl:grid-cols-2">
        {products.map((product, index) => {
          const prices = product.variants.map((variant) => variant.priceToman)
          const stock = stockOf(product)
          const photo = product.images[0] && shownPhoto(product.images[0])
          return (
            <li key={product.id} className="rounded-2xl border border-line bg-surface p-3">
              <Link href={`/admin/products/${product.slug}`} className="flex items-center gap-3">
                <span className="relative block size-18 shrink-0 overflow-hidden rounded-xl" style={{ backgroundColor: TILES[product.accent] }}>
                  {photo && (
                    <Image src={photo.url} alt="" fill sizes="72px" className={photo.onTile ? 'object-contain mix-blend-multiply' : 'object-cover'} />
                  )}
                </span>
                <span className="min-w-0 flex-1 text-sm">
                  <span className="block text-base font-bold text-strong">{product.nameFa}</span>
                  <span className="block text-body">
                    {prices.length ? formatPrice(Math.min(...prices), Math.max(...prices)) : 'بدون قیمت'}
                  </span>
                  <span className="block text-soft">
                    <span className={stock > 0 ? undefined : 'font-bold text-danger'}>
                      {stock > 0 ? `موجودی ${formatNumber(stock)}` : 'ناموجود'}
                    </span>
                    {' · '}
                    {product.category.nameFa}
                  </span>
                  {!product.isActive && <span className="block font-bold text-warn">پنهان</span>}
                  {product.isActive && !product.category.isActive && <span className="block font-bold text-warn">دسته‌ش پنهانه</span>}
                </span>
              </Link>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3">
                <RowAction
                  action={showProductAction}
                  fields={{ id: product.id, show: product.isActive ? 'no' : 'yes' }}
                  label={`${product.isActive ? 'پنهان کردن' : 'نمایش'} ${product.nameFa}`}
                >
                  {product.isActive ? 'پنهان کن' : 'نشون بده'}
                </RowAction>
                {sorting && (
                  <MoveButtons action={moveProductAction} id={product.id} label={product.nameFa} index={index} count={products.length} />
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {!products.length && (
        <p className="mt-6 border-y border-line py-12 text-center text-sm text-body">
          محصولی با این مشخصات نیست.{' '}
          <Link href={hrefWith('/admin/products', {})} className="inline-flex min-h-11 items-center text-brand underline underline-offset-4">
            دیدن همه
          </Link>
        </p>
      )}
    </section>
  )
}
