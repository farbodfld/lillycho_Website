import { toCard, type CardProduct, type Product } from '@/lib/catalog-types'
import { searchIndex } from '@/lib/search'

/** A card with what a list needs to search and filter it. */
export type ListedProduct = CardProduct & { search: string; types: string[] }

/** The kinds of a product named in its own options, such as «تلخ» or «شیری». */
const kinds = (product: Product) =>
  (product.options ?? []).filter((group) => group.label.startsWith('نوع')).flatMap((group) => group.values)

/**
 * With `byCategory`, the type of a product is its category. Inside a category it
 * is a kind that at least two of its products come in.
 */
export function toListing(products: Product[], byCategory?: Record<string, string>): ListedProduct[] {
  const seen = new Map<string, number>()
  for (const product of products) for (const kind of new Set(kinds(product))) seen.set(kind, (seen.get(kind) ?? 0) + 1)
  return products.map((product) => ({
    ...toCard(product),
    search: searchIndex(product.nameFa, product.descriptionFa),
    types: byCategory
      ? [byCategory[product.category]].filter(Boolean)
      : kinds(product).filter((kind) => (seen.get(kind) ?? 0) > 1),
  }))
}
