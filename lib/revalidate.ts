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
 * `alsoIn` names further categories, such as the one a product has just left.
 *
 * Not callable while a page is rendering — wrap it in `after()` there.
 */
export async function revalidateStorefront(slugs: string[], alsoIn: string[] = []) {
  if (slugs.length === 0) return
  const products = await db.product.findMany({
    where: { slug: { in: [...new Set(slugs)] } },
    select: { category: { select: { slug: true } } },
  })

  revalidatePath('/')
  revalidatePath('/products')
  // By the names given, because one of them may just have been deleted.
  for (const slug of new Set(slugs)) revalidatePath(`/product/${slug}`)
  const categories = new Set([...alsoIn, ...products.map((product) => product.category.slug)])
  for (const category of categories) revalidatePath(`/category/${category}`)
  if (categories.has('courses')) revalidatePath('/course')
}

/** The menu is on every page, so a change to the categories touches all of them. */
export const revalidateEverything = () => revalidatePath('/', 'layout')
