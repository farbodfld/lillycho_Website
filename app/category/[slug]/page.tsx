import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getProductsByCategory } from '@/lib/catalog'
import type { Category } from '@/lib/catalog-types'
import { categoryMeta } from '@/data/site'
import { toListing } from '@/lib/listing'
import { ProductBrowser } from '@/components/ProductBrowser'

/** Actions refresh this page when stock or prices change; this is the safety net. */
export const revalidate = 300

const CATEGORIES: Category[] = ['crystals', 'chocolates', 'courses']

export function generateStaticParams() {
  return CATEGORIES.map((slug) => ({ slug }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const meta = categoryMeta[slug as Category]
  if (!meta) return {}
  return { title: meta.labelFa, description: meta.leadFa }
}

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  if (!CATEGORIES.includes(slug as Category)) notFound()

  const category = slug as Category
  const meta = categoryMeta[category]
  const products = await getProductsByCategory(category)

  return (
    <div className="wrap pt-8 lg:pt-12">
      <h1 className="section-title">{meta.labelFa}</h1>
      <p className="mt-1.5 max-w-2xl">{meta.leadFa}</p>
      <ProductBrowser products={toListing(products)} />
    </div>
  )
}
