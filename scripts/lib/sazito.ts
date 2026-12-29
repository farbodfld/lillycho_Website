/**
 * Reading a shop on Sazito from its public pages.
 *
 * Every page carries the shop's own data as `window.__PRELOADED_STATE__`, with
 * the exact price and stock of every variant. The structured data beside it only
 * has a price range.
 */

export interface SourceVariant {
  options: Record<string, string>
  priceToman: number
  /** Null: can be ordered, but the shop does not count it. */
  stock: number | null
}

export interface SourceProduct {
  sourceSlug: string
  nameFa: string
  categoriesFa: string[]
  descriptionHtml: string
  images: string[]
  variants: SourceVariant[]
}

const ESCAPES: Record<string, string> = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', 0: '\0' }

/** What a quoted JavaScript string stands for, without running it. */
export const unquote = (literal: string) =>
  literal.replace(/\\(?:u([0-9a-fA-F]{4})|x([0-9a-fA-F]{2})|([\s\S]))/g, (_, u, x, other) =>
    u || x ? String.fromCharCode(parseInt(u ?? x, 16)) : (ESCAPES[other] ?? other),
  )

export function readState(html: string): Record<string, unknown> | null {
  const found = /__PRELOADED_STATE__\s*=\s*JSON\.parse\('((?:[^'\\]|\\[\s\S])*)'\)/.exec(html)
  return found ? (JSON.parse(unquote(found[1])) as Record<string, unknown>) : null
}

interface RawVariant {
  enabled: boolean
  price: number
  stock_number: number
  is_stock_managed: boolean
  sort_index: number
  product_attributes: { name: string; value: string | { value: string } }[]
}
interface RawProduct {
  name: string
  enabled: boolean
  images: { url: string }[]
  product_categories: { name: string }[]
  product_attributes: { name: string; value: unknown }[]
  product_variants: RawVariant[]
}

const tidy = (text: string) => text.replace(/\s+/g, ' ').trim()

/** Null when the page is not a product that is on sale. */
export function readProduct(html: string, sourceSlug: string): SourceProduct | null {
  const state = readState(html) as { entity_route?: { other_props?: Partial<RawProduct> } } | null
  const raw = state?.entity_route?.other_props
  if (!raw?.product_variants || raw.enabled === false) return null
  const text = raw.product_attributes?.find((attribute) => attribute.name === 'description')?.value

  return {
    sourceSlug,
    nameFa: tidy(raw.name ?? ''),
    categoriesFa: (raw.product_categories ?? []).map((category) => tidy(category.name)),
    descriptionHtml: typeof text === 'string' ? text : '',
    images: (raw.images ?? []).map((image) => image.url).filter(Boolean),
    variants: raw.product_variants
      .filter((variant) => variant.enabled)
      .sort((a, b) => a.sort_index - b.sort_index)
      .map((variant) => ({
        options: Object.fromEntries(
          (variant.product_attributes ?? []).map(({ name, value }) => [tidy(name), tidy(typeof value === 'string' ? value : (value?.value ?? ''))]),
        ),
        priceToman: variant.price,
        stock: variant.is_stock_managed ? Math.max(0, variant.stock_number) : null,
      })),
  }
}

/** «مدت زمان ارسال سفارش ها ۴ الی ۵ روز کاری» in the bar above every page. */
export function readDays(html: string): string | null {
  return /[۰-۹0-9]+\s*(?:تا|الی|-)\s*[۰-۹0-9]+\s*روز(?:\s*کاری)?/.exec(html)?.[0] ?? null
}
