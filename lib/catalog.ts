import 'server-only'
import { db } from '@/lib/db'
import {
  leadVariant,
  shownPhoto,
  type JewelName,
  type OptionGroup,
  type Product,
  type Variant,
} from '@/lib/catalog-types'

/**
 * Reading the catalogue out of the database.
 *
 * Everything here returns the same `Product` shape the storefront was already
 * built against, so `ProductCard`, `ProductImage`, `CategoryBrowser`,
 * `CrystalGallery` and `ProductDetail` did not have to change when the source
 * moved from a generated file to Postgres.
 *
 * Prices and stock are derived from the variants on the way out. A product is
 * in stock when there is enough for the smallest order; it leads with its cheapest
 * variant's price and shows a range when the dearest costs more.
 */

/** What the shop shows and sells. Everything else is only in the panel. */
export const ON_SALE = {
  isActive: true,
  category: { isActive: true },
  variants: { some: { isActive: true } },
} as const

export const PRODUCT_INCLUDE = {
  category: true,
  images: { orderBy: { sortOrder: 'asc' } },
  optionGroups: {
    orderBy: { sortOrder: 'asc' },
    include: { values: { orderBy: { sortOrder: 'asc' } } },
  },
  variants: {
    where: { isActive: true },
    orderBy: { sortOrder: 'asc' },
  },
} as const

type Row = Awaited<ReturnType<typeof db.product.findFirstOrThrow<{ include: typeof PRODUCT_INCLUDE }>>>

export function toProduct(row: Row): Product {
  const variants: Variant[] = row.variants.map((variant) => ({
    id: variant.id,
    options: (variant.options ?? {}) as Record<string, string>,
    priceToman: variant.priceToman,
    stock: variant.stock,
    isDefault: variant.isDefault,
  }))

  // Access to a course is bought once.
  const minQuantity = row.isDigital ? 1 : row.minQuantity

  const lead = leadVariant(variants)
  const prices = variants.map((v) => v.priceToman)
  const max = prices.length ? Math.max(...prices) : 0
  const min = lead?.priceToman ?? 0

  const options: OptionGroup[] = row.optionGroups.map((group) => ({
    label: group.label,
    values: group.values.map((value) => value.value),
  }))

  return {
    slug: row.slug,
    ...(row.sourceSlug ? { sourceSlug: row.sourceSlug } : {}),
    nameFa: row.nameFa,
    category: row.category.slug,
    categoryNameFa: row.category.nameFa,
    priceToman: min,
    ...(max > min ? { priceMaxToman: max } : {}),
    minQuantity,
    // Less than the smallest order is as good as sold out.
    inStock: variants.reduce((sum, variant) => sum + variant.stock, 0) >= minQuantity,
    ...(row.pieceCount !== null ? { pieceCount: row.pieceCount } : {}),
    accent: row.accent as JewelName,
    ...(row.rainbow ? { rainbow: true as const } : {}),
    ...(options.length ? { options } : {}),
    variants,
    isDigital: row.isDigital,
    images: row.images.map((image) => image.url),
    photos: row.images.map(shownPhoto),
    descriptionFa: row.descriptionFa,
    descriptionHtml: row.descriptionHtml,
    facts: {
      occasionsFa: row.occasionsFa,
      tasteFa: row.tasteFa,
      typeFa: row.typeFa,
      sizeFa: row.sizeFa,
      weightGrams: row.weightGrams,
      ingredientsFa: row.ingredientsFa,
      allergensFa: row.allergensFa,
      storageFa: row.storageFa,
    },
  }
}

/** What is in stock comes first; the rest of the order is the one set in the panel. */
const STOREFRONT_ORDER = (a: Product, b: Product) => Number(b.inStock) - Number(a.inStock)

export async function getProducts(): Promise<Product[]> {
  const rows = await db.product.findMany({
    where: ON_SALE,
    include: PRODUCT_INCLUDE,
    orderBy: [{ category: { sortOrder: 'asc' } }, { sortOrder: 'asc' }],
  })
  return rows.map(toProduct)
}

export async function getProductsByCategory(category: string): Promise<Product[]> {
  const rows = await db.product.findMany({
    where: { ...ON_SALE, category: { slug: category, isActive: true } },
    include: PRODUCT_INCLUDE,
    orderBy: { sortOrder: 'asc' },
  })
  return rows.map(toProduct).sort(STOREFRONT_ORDER)
}

export async function getProductBySlug(slug: string): Promise<Product | null> {
  const row = await db.product.findFirst({
    where: { slug, ...ON_SALE },
    include: PRODUCT_INCLUDE,
  })
  return row ? toProduct(row) : null
}

/** What the sitemap needs to know of each product. */
export async function getListedProducts() {
  return db.product.findMany({
    where: ON_SALE,
    select: { slug: true, isDigital: true, updatedAt: true, images: { orderBy: { sortOrder: 'asc' }, take: 1, select: { url: true } } },
    orderBy: [{ category: { sortOrder: 'asc' } }, { sortOrder: 'asc' }],
  })
}

/** Slugs for `generateStaticParams`. Inactive products are not pre-rendered. */
export async function getProductSlugs(): Promise<string[]> {
  const rows = await db.product.findMany({
    where: ON_SALE,
    select: { slug: true },
  })
  return rows.map((row) => row.slug)
}

/** The categories a visitor can open: shown, and with something in them. */
export async function getCategories() {
  return db.category.findMany({
    where: { isActive: true, products: { some: { isActive: true, variants: { some: { isActive: true } } } } },
    orderBy: { sortOrder: 'asc' },
  })
}

/** What goes with a product: things that can be bought now, its own category first. */
export async function getRelatedProducts(product: Product, take = 4): Promise<Product[]> {
  const own = (other: Product) => Number(other.category === product.category)
  return (await getProducts())
    .filter((other) => other.inStock && other.slug !== product.slug)
    .sort((a, b) => own(b) - own(a) || Number(a.isDigital) - Number(b.isDigital) || STOREFRONT_ORDER(a, b))
    .slice(0, take)
}

/** The ways of sending that are on offer, as the brand describes them. */
export async function getCarriers() {
  return db.shippingMethod.findMany({
    where: { isActive: true },
    select: { nameFa: true, descriptionFa: true },
    orderBy: { sortOrder: 'asc' },
  })
}

/** The best sellers chosen in the panel, without the ones sold out right now. */
export async function getBestSellers(): Promise<Product[]> {
  const rows = await db.product.findMany({
    where: { ...ON_SALE, bestSellerRank: { not: null } },
    include: PRODUCT_INCLUDE,
    orderBy: { bestSellerRank: 'asc' },
  })
  return rows.map(toProduct).filter((product) => product.inStock)
}

/** Occasions with a gift that can be bought now, in the order set in the panel. */
export async function getOccasions() {
  const rows = await db.occasion.findMany({
    where: { product: ON_SALE },
    include: { product: { include: PRODUCT_INCLUDE } },
    orderBy: [{ sortOrder: 'asc' }, { nameFa: 'asc' }],
  })
  return rows
    .map(({ id, nameFa, lineFa, product }) => ({ id, nameFa, lineFa, product: toProduct(product) }))
    .filter(({ product }) => product.inStock)
}
