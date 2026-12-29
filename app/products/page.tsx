import { getCategories, getProducts } from '@/lib/catalog'
import { toListing } from '@/lib/listing'
import { ProductBrowser } from '@/components/ProductBrowser'
import { pageMeta } from '@/lib/seo'

/** Actions refresh this page when stock or prices change; this is the safety net. */
export const revalidate = 300

export const metadata = pageMeta({
  path: '/products',
  title: 'همه‌ی محصولات',
  description: 'همه‌ی شکلات‌های دست‌ساز و کریستال‌های خوراکی لی‌لی‌چو با قیمت و موجودی، و ارسال به سراسر ایران.',
})

export default async function ProductsPage() {
  const [products, categories] = await Promise.all([getProducts(), getCategories()])
  const names = Object.fromEntries(categories.map((category) => [category.slug, category.nameFa]))

  return (
    <div className="wrap pt-8 lg:pt-12">
      <h1 className="section-title">همه‌ی محصولات</h1>
      <ProductBrowser products={toListing(products, names)} />
    </div>
  )
}
