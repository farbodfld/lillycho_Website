import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireAdmin } from '@/lib/auth/dal'
import { db } from '@/lib/db'
import { ProductEditor } from '@/components/admin/ProductEditor'

export const dynamic = 'force-dynamic'

export default async function AdminProductDetail({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  await requireAdmin()
  const { slug } = await params

  const [product, categories] = await Promise.all([
    db.product.findUnique({
      where: { slug },
      include: {
        category: true,
        images: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
        optionGroups: { orderBy: { sortOrder: 'asc' }, include: { values: { orderBy: { sortOrder: 'asc' } } } },
        variants: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
      },
    }),
    db.category.findMany({ orderBy: { sortOrder: 'asc' }, select: { id: true, nameFa: true } }),
  ])
  if (!product) notFound()

  return (
    <section aria-labelledby="edit-heading">
      <Link href="/admin/products" className="inline-flex min-h-11 items-center text-sm text-body underline underline-offset-4">
        → همه‌ی محصولات
      </Link>

      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-4">
        <h2 id="edit-heading" className="font-display text-2xl text-strong">
          {product.nameFa}
        </h2>
        {product.isActive && product.category.isActive ? (
          <Link href={`/product/${product.slug}`} target="_blank" className="inline-flex min-h-11 items-center text-sm text-brand underline underline-offset-4">
            دیدن در فروشگاه ↗
          </Link>
        ) : (
          <p className="text-sm font-bold text-warn">{product.isActive ? 'دسته‌ش پنهانه' : 'پنهان'}</p>
        )}
      </div>

      <ProductEditor
        product={{
          id: product.id,
          slug: product.slug,
          nameFa: product.nameFa,
          descriptionHtml: product.descriptionHtml,
          facts: {
            sizeFa: product.sizeFa,
            ingredientsFa: product.ingredientsFa,
            allergensFa: product.allergensFa,
            storageFa: product.storageFa,
          },
          pieceCount: product.pieceCount,
          minQuantity: product.isDigital ? null : product.minQuantity,
          accent: product.accent,
          isActive: product.isActive,
          categoryId: product.categoryId,
        }}
        categories={categories}
        groups={product.optionGroups.map(({ id, label, values }) => ({ id, label, values: values.map((row) => row.value) }))}
        images={product.images.map((image) => ({
          id: image.id,
          url: image.url,
          tileUrl: image.tileUrl,
          useOriginal: image.useOriginal,
        }))}
        variants={product.variants.map((variant) => ({
          id: variant.id,
          options: (variant.options ?? {}) as Record<string, string>,
          priceToman: variant.priceToman,
          stock: variant.stock,
          isActive: variant.isActive,
        }))}
      />
    </section>
  )
}
