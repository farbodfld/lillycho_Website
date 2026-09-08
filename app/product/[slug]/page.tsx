import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { JEWELS, productBySlug, products, productsByCategory } from '@/data/products'
import { categoryMeta, orderPolicy } from '@/data/site'
import { ProductDetail } from '@/components/product/ProductDetail'
import { ProductCard } from '@/components/ProductCard'

export function generateStaticParams() {
  return products.map((p) => ({ slug: p.slug }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const product = productBySlug(slug)
  if (!product) return {}
  return {
    title: product.nameFa,
    // The source description is one long paragraph; a trimmed lead is enough here.
    description: product.descriptionFa.slice(0, 160),
    openGraph: { images: product.images.slice(0, 1) },
  }
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const product = productBySlug(slug)
  if (!product) notFound()

  const related = productsByCategory(product.category)
    .filter((p) => p.slug !== product.slug)
    .sort((a, b) => Number(b.inStock) - Number(a.inStock))
    .slice(0, 4)

  return (
    <div className="px-6 pt-8 pb-24 sm:px-10" style={{ '--accent': JEWELS[product.accent] } as React.CSSProperties}>
      <div className="mx-auto max-w-6xl">
        <nav aria-label="مسیر" className="flex items-center gap-2 text-2xs text-lilac">
          <Link href="/" className="min-h-11 py-3 transition-colors hover:text-cream">
            صفحه اصلی
          </Link>
          <span aria-hidden>/</span>
          <Link
            href={`/category/${product.category}`}
            className="min-h-11 py-3 transition-colors hover:text-cream"
          >
            {categoryMeta[product.category].labelFa}
          </Link>
        </nav>

        <ProductDetail product={product} />

        <section aria-labelledby="policy-heading" className="mt-20 border-t border-lilac/15 pt-10">
          <h2 id="policy-heading" className="font-display text-xl text-cream">
            قبل از سفارش
          </h2>
          <dl className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {orderPolicy.slice(0, 3).map((item) => (
              <div key={item.titleFa}>
                <dt className="text-sm text-gold">{item.titleFa}</dt>
                <dd className="mt-1.5 text-sm leading-loose text-mauve">{item.bodyFa}</dd>
              </div>
            ))}
          </dl>
        </section>

        {related.length > 0 && (
          <section aria-labelledby="related-heading" className="mt-20">
            <h2 id="related-heading" className="font-display text-xl text-cream">
              اینا رو هم ببین
            </h2>
            <ul className="mt-8 grid grid-cols-2 gap-x-5 gap-y-12 lg:grid-cols-4">
              {related.map((item) => (
                <li key={item.slug}>
                  <ProductCard product={item} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  )
}
