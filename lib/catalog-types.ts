/**
 * The catalogue's shape, shared by the database layer, the seed fixture and the
 * components.
 *
 * This is deliberately separate from `data/products.ts`: that file is generated
 * and carries every product's full Persian description, so a client component
 * importing `JEWELS` from it would ship a hundred kilobytes of copy to the
 * browser to read thirteen hex values.
 *
 * Nothing here touches the database, so client components can import it freely.
 */

/** Jewel accents sampled from `assets/final_here_section_video.mp4`. */
export const JEWELS = {
  ruby: '#E23644',
  berry: '#D03A7C',
  rose: '#F0619B',
  tangerine: '#F57A23',
  amber: '#F5A623',
  citrus: '#E8C22A',
  leaf: '#5FA318',
  teal: '#1A8D97',
  indigo: '#5A6BD4',
  grape: '#9A54C6',
  caramel: '#C98A3E',
  cocoa: '#A87450',
  coconut: '#D6C39B',
} as const

export type JewelName = keyof typeof JEWELS
export type Category = 'crystals' | 'chocolates' | 'courses'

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
  category: Category
  /** Lowest active variant price, in تومان. */
  priceToman: number
  /** Present only when variants price differently; the top of the range. */
  priceMaxToman?: number
  inStock: boolean
  pieceCount?: number
  accent: JewelName
  /** Multi-flavour products shown with the whole jewel range, not one accent. */
  rainbow?: true
  options?: OptionGroup[]
  variants?: Variant[]
  isDigital?: boolean
  images: string[]
  /** Flattened copy, used for meta descriptions and previews. */
  descriptionFa: string
  /** The brand's own copy with its paragraph structure, in a safe tag subset. */
  descriptionHtml: string
}

/** The cheapest active variant, which is the price the storefront leads with. */
export function leadVariant(variants: Variant[]): Variant | undefined {
  return [...variants].sort((a, b) => a.priceToman - b.priceToman)[0]
}
