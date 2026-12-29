import 'server-only'
import { db } from '@/lib/db'
import { getCategories, ON_SALE } from '@/lib/catalog'
import { normalise } from '@/lib/search'

/**
 * Addresses of the shop's previous site, which had Persian names in them.
 * Search engines and old links still use those. /about and /contact are in
 * next.config.ts, because their addresses never change.
 */

export interface Destination {
  path: string
  /** Only when it is really the same thing: browsers and search engines remember it. */
  permanent: boolean
}

const decode = (slug: string) => {
  try {
    return decodeURIComponent(slug).normalize('NFC')
  } catch {
    return slug
  }
}
const isPersian = (text: string) => /[\u0600-\u06ff]/.test(text)
const ELSEWHERE: Destination = { path: '/products', permanent: false }

export async function oldProduct(slug: string): Promise<Destination | null> {
  const old = decode(slug)
  if (!isPersian(old)) return null
  const product = await db.product.findFirst({
    where: { sourceSlug: old, ...ON_SALE },
    select: { slug: true },
  })
  return product ? { path: `/product/${product.slug}`, permanent: true } : ELSEWHERE
}

export async function oldCategory(slug: string): Promise<Destination | null> {
  const old = decode(slug)
  if (!isPersian(old)) return null
  const name = (text: string) => normalise(text).replaceAll(' ', '')
  const category = (await getCategories()).find(({ nameFa }) => name(nameFa) === name(old))
  if (!category) return ELSEWHERE
  return { path: category.slug === 'courses' ? '/course' : `/category/${category.slug}`, permanent: true }
}
