import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getProductsByCategory } from '@/lib/catalog'
import type { Category } from '@/lib/catalog-types'
import { categoryMeta } from '@/data/site'
import { CategoryBrowser } from '@/components/CategoryBrowser'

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
    <div className="px-6 pt-14 pb-24 sm:px-10">
      <div className="mx-auto max-w-7xl">
        <header className="max-w-2xl">
          <h1 className="font-display text-4xl text-cream md:text-5xl">{meta.labelFa}</h1>
          <p className="mt-4 text-base leading-loose text-mauve">{meta.leadFa}</p>
        </header>

        <CategoryBrowser products={products} />
      </div>
    </div>
  )
}
