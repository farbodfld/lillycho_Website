import 'server-only'
import { revalidatePath } from 'next/cache'
import { db } from '@/lib/db'

/**
 * The storefront pages that show a product.
 *
 * They are prerendered, so any change to stock, price or a product must name
 * them. This is the only place that knows which they are. `revalidate = 300` on
 * the same pages is the safety net if a call is ever missed.
 *
 * Not callable while a page is rendering — wrap it in `after()` there.
 */
export async function revalidateStorefront(slugs: string[]) {
  if (slugs.length === 0) return
  const products = await db.product.findMany({
    where: { slug: { in: [...new Set(slugs)] } },
    select: { slug: true, category: { select: { slug: true } } },
  })

  revalidatePath('/')
  revalidatePath('/products')
  for (const { slug } of products) revalidatePath(`/product/${slug}`)
  const categories = new Set(products.map((product) => product.category.slug))
  for (const category of categories) revalidatePath(`/category/${category}`)
  if (categories.has('courses')) revalidatePath('/course')
}
