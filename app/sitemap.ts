import type { MetadataRoute } from 'next'
import { getCategories, getListedProducts } from '@/lib/catalog'
import { absolute } from '@/lib/seo'

/** Actions refresh this when a product changes; this is the safety net. */
export const revalidate = 300

const PAGES = [
  '/', '/products', '/custom-order', '/about', '/contact', '/faq',
  '/guides/edible-crystal', '/guides/crystal-storage', '/terms', '/shipping', '/privacy',
]

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, categories] = await Promise.all([getListedProducts(), getCategories()])
  return [
    ...PAGES.map((path) => ({ url: absolute(path) })),
    // The course has a page of its own, which stands for its category too.
    ...categories.map(({ slug }) => ({ url: absolute(slug === 'courses' ? '/course' : `/category/${slug}`) })),
    ...products
      .filter((product) => !product.isDigital)
      .map((product) => ({
        url: absolute(`/product/${product.slug}`),
        lastModified: product.updatedAt,
        images: product.images.slice(0, 1).map((image) => absolute(image.url)),
      })),
  ]
}
