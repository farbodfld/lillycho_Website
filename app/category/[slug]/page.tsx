import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getCategories, getProductsByCategory } from '@/lib/catalog'
import { toListing } from '@/lib/listing'
import { ProductBrowser } from '@/components/ProductBrowser'

/** Actions refresh this page when stock or prices change; this is the safety net. */
export const revalidate = 300

export async function generateStaticParams() {
  return (await getCategories()).map(({ slug }) => ({ slug }))
}

const find = async (slug: string) => (await getCategories()).find((category) => category.slug === slug)

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const category = await find(slug)
  if (!category) return {}
  return { title: category.nameFa, description: category.leadFa || undefined }
}

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const [category, products] = await Promise.all([find(slug), getProductsByCategory(slug)])
  if (!category) notFound()

  return (
    <div className="wrap pt-8 lg:pt-12">
      <h1 className="section-title">{category.nameFa}</h1>
      {category.leadFa && <p className="mt-1.5 max-w-2xl">{category.leadFa}</p>}
      <ProductBrowser products={toListing(products)} />
    </div>
  )
}
