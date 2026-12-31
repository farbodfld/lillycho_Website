import 'server-only'
import type { Codes } from '@/lib/ai/codes'
import { normalise } from '@/lib/search'

/** Finding a product by the words people use, and describing it with codes. */

export interface Listed {
  id: string
  nameFa: string
  /** Everything else it can be found by. */
  words: string
  minQuantity: number
  optionGroups: { label: string; values: string[] }[]
  variants: { id: string; options: Record<string, string>; priceToman: number; stock: number }[]
}

const SKIP = new Set(['برای', 'یه', 'یک', 'از', 'با', 'که', 'رو', 'را', 'و', 'هدیه', 'محصول', 'شکلاتی', 'های', 'ها', 'تو', 'مدل', 'سایز'])
const SPOKEN: [RegExp, string][] = [[/^کوچیک/, 'کوچک'], [/^بادوم/, 'بادام'], [/^هندونه/, 'هندوانه']]
const joined = (text: string) => normalise(text).replaceAll(' ', '')

function forms(word: string): string[] {
  const written = SPOKEN.reduce((text, [from, to]) => text.replace(from, to), word)
  const stem = written.replace(/(?:های|ها|ا)$/, '')
  return [...new Set([word, written, ...(stem.length >= 3 ? [stem] : [])])]
}

/** The best matches first; nothing that fits half as well as the best one. */
export function rank<T extends Listed>(text: string, products: T[]): T[] {
  const all = normalise(text).split(' ').filter(Boolean)
  const words = all.filter((word) => !SKIP.has(word))
  const wanted = (words.length ? words : all).map(forms)
  const scored = products.map((product) => {
    const name = joined(product.nameFa)
    const rest = joined(`${product.words} ${product.optionGroups.flatMap((group) => group.values).join(' ')}`)
    const score = wanted.reduce(
      (sum, options) => sum + (options.some((word) => name.includes(word)) ? 3 : options.some((word) => rest.includes(word)) ? 1 : 0),
      wanted.length && name.includes(joined(text)) ? 5 : 0,
    )
    return { product, score }
  })
  const best = Math.max(0, ...scored.map((row) => row.score))
  return scored
    .filter(({ score }) => score > 0 && score > best / 2)
    .sort((a, b) => b.score - a.score)
    .map(({ product }) => product)
}

export const priceRange = (variants: { priceToman: number }[]) => {
  const prices = variants.map((variant) => variant.priceToman)
  return { from: Math.min(...prices), to: Math.max(...prices) }
}
const priceFields = (variants: { priceToman: number }[]) => {
  const { from, to } = priceRange(variants)
  return from === to ? { price_toman: from } : { price_from_toman: from, price_to_toman: to }
}

export const nameOf = (options: Record<string, string>) => Object.values(options).join('، ')

/** One line per variant, because a line survives where a nested field does not. */
function variantLines(product: Listed, codes: Codes, forStaff: boolean) {
  return product.variants.map((variant) => {
    const code = codes.give({ productId: product.id, variantId: variant.id })
    const stock = forStaff ? `stock ${variant.stock}` : variant.stock > 0 ? 'in stock' : 'out of stock'
    return `${code}: ${nameOf(variant.options) || product.nameFa} | ${variant.priceToman} toman | ${stock}`
  })
}

const MANY = 40

/** For staff: the code of the whole product, of every size, and of every variant. */
export function describeForStaff(product: Listed, codes: Codes, detailed: boolean) {
  const code = codes.give({ productId: product.id })
  const base = {
    name: product.nameFa,
    code,
    code_means: product.variants.length > 1 ? `all ${product.variants.length} variants together` : 'its only variant',
    ...priceFields(product.variants),
    stock: product.variants.reduce((sum, variant) => sum + variant.stock, 0),
  }
  if (!detailed || product.variants.length < 2) return base
  const groups =
    product.optionGroups.length < 2
      ? []
      : product.optionGroups.flatMap(({ label, values }) =>
          values.flatMap((value) => {
            const some = product.variants.filter((variant) => variant.options[label] === value)
            if (!some.length) return []
            const { from, to } = priceRange(some)
            return `${codes.give({ productId: product.id, option: { [label]: value } })}: ${label} ${value}, all ${some.length} variants | ${from === to ? from : `${from} to ${to}`} toman`
          }),
        )
  return {
    ...base,
    ...(groups.length ? { groups } : {}),
    variants: variantLines(product, codes, true).slice(0, MANY),
  }
}

export function describeForCustomer(product: Listed, codes: Codes) {
  return {
    name: product.nameFa,
    code: codes.give({ productId: product.id }),
    ...priceFields(product.variants),
    in_stock: product.variants.some((variant) => variant.stock > 0),
    ...(product.minQuantity > 1 ? { minimum_quantity: product.minQuantity } : {}),
    ...(product.variants.length > 1
      ? { options: product.optionGroups.map(({ label, values }) => `${label}: ${values.join('، ')}`) }
      : {}),
  }
}

export const variantsForCustomer = (product: Listed, codes: Codes) => variantLines(product, codes, false).slice(0, MANY)
