import 'server-only'
import { revalidatePath } from 'next/cache'
import { after } from 'next/server'
import { db } from '@/lib/db'

/** Longer than any of these pages takes to render. */
const RENDER_MS = process.env.NODE_ENV === 'test' ? 0 : 3000

/**
 * Marks pages as out of date, now and once more a moment later.
 *
 * Next.js dates a page by when its render *ended*. One that began before a
 * change and ends after it holds the old facts and still counts as new, and
 * would stay for five minutes. The second time catches it.
 */
function refresh(mark: () => void) {
  mark()
  after(async () => {
    await new Promise((resolve) => setTimeout(resolve, RENDER_MS))
    mark()
  })
}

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

  const categories = new Set([...alsoIn, ...products.map((product) => product.category.slug)])
  const pages = [
    '/',
    '/products',
    // By the names given, because one of them may just have been deleted.
    ...[...new Set(slugs)].map((slug) => `/product/${slug}`),
    ...[...categories].map((category) => `/category/${category}`),
    ...(categories.has('courses') ? ['/course'] : []),
    '/sitemap.xml',
    '/feed/google.xml',
  ]
  refresh(() => pages.forEach((page) => revalidatePath(page)))
}

export const revalidateHome = () => refresh(() => revalidatePath('/'))

/** The menu is on every page, so a change to the categories touches all of them. */
export const revalidateEverything = () => refresh(() => revalidatePath('/', 'layout'))
