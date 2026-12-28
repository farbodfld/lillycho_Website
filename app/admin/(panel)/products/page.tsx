import Link from 'next/link'
import { requireAdmin } from '@/lib/auth/dal'
import { db } from '@/lib/db'
import { formatToman, toPersianDigits } from '@/lib/format'
import { cn } from '@/lib/cn'

export const dynamic = 'force-dynamic'

export default async function AdminProducts() {
  await requireAdmin()

  const products = await db.product.findMany({
    orderBy: [{ category: { sortOrder: 'asc' } }, { sortOrder: 'asc' }],
    include: {
      category: true,
      variants: { where: { isActive: true } },
      _count: { select: { images: true } },
    },
  })

  const lowStock = products.filter((p) => p.variants.every((v) => v.stock <= 0)).length

  return (
    <section aria-labelledby="products-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <h2 id="products-heading" className="font-display text-xl text-cream">
          محصولات
        </h2>
        <p className="text-2xs text-lilac">
          {toPersianDigits(products.length)} محصول — {toPersianDigits(lowStock)} تا کاملاً ناموجود
        </p>
      </div>

      <div className="mt-6 overflow-x-auto">
        <table className="w-full min-w-[720px] text-start text-sm">
          <thead>
            <tr className="border-b border-lilac/20 text-2xs text-lilac">
              <th scope="col" className="pb-3 text-start font-normal">محصول</th>
              <th scope="col" className="pb-3 text-start font-normal">دسته</th>
              <th scope="col" className="pb-3 text-start font-normal">واریانت</th>
              <th scope="col" className="pb-3 text-start font-normal">قیمت</th>
              <th scope="col" className="pb-3 text-start font-normal">موجودی</th>
              <th scope="col" className="pb-3 text-start font-normal">عکس</th>
              <th scope="col" className="pb-3 text-start font-normal">وضعیت</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-lilac/10">
            {products.map((product) => {
              const prices = product.variants.map((v) => v.priceToman)
              const stock = product.variants.reduce((sum, v) => sum + v.stock, 0)
              const min = prices.length ? Math.min(...prices) : 0
              const max = prices.length ? Math.max(...prices) : 0

              return (
                <tr key={product.id}>
                  <td className="py-3">
                    <Link
                      href={`/admin/products/${product.slug}`}
                      className="inline-flex min-h-11 items-center text-cream underline underline-offset-4 hover:text-gold"
                    >
                      {product.nameFa}
                    </Link>
                  </td>
                  <td className="py-3 text-2xs text-lilac">{product.category.nameFa}</td>
                  <td className="py-3 text-mauve">{toPersianDigits(product.variants.length)}</td>
                  <td className="py-3 text-gold">
                    {max > min ? `از ${formatToman(min)}` : formatToman(min)}
                  </td>
                  <td className={cn('py-3', stock > 0 ? 'text-mauve' : 'text-ruby')}>
                    {toPersianDigits(stock)}
                  </td>
                  <td className="py-3 text-2xs text-lilac">
                    {toPersianDigits(product._count.images)}
                  </td>
                  <td className="py-3 text-2xs">
                    <span className={product.isActive ? 'text-leaf' : 'text-lilac'}>
                      {product.isActive ? 'فعال' : 'غیرفعال'}
                    </span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
