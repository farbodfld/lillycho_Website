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

  const product = await db.product.findUnique({
    where: { slug },
    include: {
      category: true,
      images: { orderBy: { sortOrder: 'asc' } },
      variants: { orderBy: { sortOrder: 'asc' } },
    },
  })
  if (!product) notFound()

  return (
    <section aria-labelledby="edit-heading">
      <Link href="/admin/products" className="inline-flex min-h-11 items-center text-2xs text-soft underline underline-offset-4">
        ← همه‌ی محصولات
      </Link>

      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-4">
        <h2 id="edit-heading" className="font-display text-2xl text-strong">
          {product.nameFa}
        </h2>
        <Link
          href={`/product/${product.slug}`}
          target="_blank"
          className="inline-flex min-h-11 items-center text-2xs text-brand underline underline-offset-4"
        >
          دیدن در فروشگاه ↗
        </Link>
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
          accent: product.accent,
          isActive: product.isActive,
          categoryNameFa: product.category.nameFa,
        }}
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
