/**
 * The catalogue's shape, shared by the database layer, the seed fixture and the
 * components.
 *
 * Nothing here touches the database, so client components can import it freely.
 * `data/products.ts` is not for them: it carries every product's full text.
 */

/**
 * The flat light colour behind a product's photo, by its accent. Dark text is
 * readable on every one of them; `scripts/contrast.mjs` checks it.
 */
export const TILES = {
  ruby: '#F8C9CB',
  berry: '#F6CFE0',
  rose: '#FBDCE8',
  tangerine: '#FFDCC2',
  amber: '#FFE2A3',
  citrus: '#FBEDB0',
  leaf: '#D6EDC0',
  teal: '#D9E9E6',
  indigo: '#DCE0F6',
  grape: '#EAD9F3',
  caramel: '#F8E3C4',
  cocoa: '#EEDDCF',
  coconut: '#F3EAD3',
} as const

export type JewelName = keyof typeof TILES

/** A variant selector, e.g. سایز → کوچک / متوسط / بزرگ. */
export interface OptionGroup {
  label: string
  values: string[]
}

/**
 * A sellable variant — one combination of option values, with its own price and
 * stock. Simple products have exactly one, with empty `options`.
 */
export interface Variant {
  id: string
  options: Record<string, string>
  priceToman: number
  stock: number
  isDefault: boolean
}

export interface Photo {
  url: string
  /** Prepared to stand on a coloured tile. Otherwise it fills the tile. */
  onTile: boolean
}

export function shownPhoto(image: { url: string; tileUrl: string | null; useOriginal: boolean }): Photo {
  return image.tileUrl && !image.useOriginal
    ? { url: image.tileUrl, onTile: true }
    : { url: image.url, onTile: false }
}

/**
 * What is known about a product, as fields.
 *
 * `null` and an empty list mean **unknown**. `allergensFa: null` is "nobody has
 * told us", never "contains no allergens", and must not be shown as if it were.
 */
export interface ProductFacts {
  occasionsFa: string[]
  tasteFa: string | null
  typeFa: string | null
  /** Sizes and weights as text, one per line. */
  sizeFa: string | null
  weightGrams: number | null
  ingredientsFa: string | null
  allergensFa: string | null
  storageFa: string | null
}

/**
 * A product as the storefront renders it.
 *
 * `priceToman` / `priceMaxToman` / `inStock` are **derived** from the variants
 * rather than stored, so a stock edit in the admin panel can never leave the
 * card and the product page disagreeing.
 */
export interface Product {
  slug: string
  sourceSlug?: string
  nameFa: string
  /** The slug of its category. */
  category: string
  categoryNameFa: string
  /** Lowest active variant price, in تومان. */
  priceToman: number
  /** Present only when variants price differently; the top of the range. */
  priceMaxToman?: number
  inStock: boolean
  pieceCount?: number
  /** The fewest that can be ordered, over all of its variants together. */
  minQuantity: number
  /** Names the colour of its tile. */
  accent: JewelName
  /** Has more than one flavour, so it is not listed as a flavour itself. */
  rainbow?: true
  options?: OptionGroup[]
  variants?: Variant[]
  isDigital?: boolean
  /** The original photos, for previews in other apps. */
  images: string[]
  /** What the shop shows for each of them. */
  photos: Photo[]
  /** Flattened copy, used for meta descriptions and previews. */
  descriptionFa: string
  /** The brand's own copy with its paragraph structure, in a safe tag subset. */
  descriptionHtml: string
  facts: ProductFacts
}

/** The cheapest active variant, which is the price the storefront leads with. */
export function leadVariant(variants: Variant[]): Variant | undefined {
  return [...variants].sort((a, b) => a.priceToman - b.priceToman)[0]
}

/** What a buyer gets before choosing: the cheapest option they can have now. */
export function firstAvailable(variants: Variant[]): Variant | undefined {
  return leadVariant(variants.filter((variant) => variant.stock > 0)) ?? leadVariant(variants)
}

/** What a card and its option sheet need. Lists reach the browser as this. */
export type CardProduct = Pick<
  Product,
  'slug' | 'nameFa' | 'category' | 'minQuantity' | 'priceToman' | 'priceMaxToman' | 'inStock' | 'accent' | 'options'
> & { photos: Photo[]; variants: Variant[] }

export const toCard = (product: Product): CardProduct => ({
  slug: product.slug,
  nameFa: product.nameFa,
  category: product.category,
  minQuantity: product.minQuantity,
  priceToman: product.priceToman,
  priceMaxToman: product.priceMaxToman,
  inStock: product.inStock,
  accent: product.accent,
  options: product.options,
  photos: product.photos.slice(0, 1),
  variants: product.variants ?? [],
})

/** The catalogue as the importer writes it, before there is a database. */
export type SeedProduct = Omit<Product, 'photos' | 'facts' | 'categoryNameFa' | 'minQuantity'>
