import { normalise } from '../../lib/search'
import type { SourceProduct, SourceVariant } from './sazito'

/**
 * What is different between the live shop and this one's database. Only
 * compares: nothing here reads a page or writes a row.
 */

export interface OurVariant {
  id: string
  options: Record<string, string>
  priceToman: number
  stock: number
  isActive: boolean
}
export interface OurProduct {
  id: string
  slug: string
  sourceSlug: string | null
  nameFa: string
  descriptionHtml: string
  isActive: boolean
  category: { id: string; nameFa: string }
  variants: OurVariant[]
}
export interface OurCategory {
  id: string
  nameFa: string
}

/** Kinds that `--only` can name. `text` is only ever reported. */
export const KINDS = ['price', 'stock', 'name', 'category', 'variant', 'new', 'gone', 'text'] as const
export type Kind = (typeof KINDS)[number]

export type Change = { product: string } & (
  | { kind: 'price'; variantId: string; model: string; from: number; to: number }
  /** `to` is null when it can be ordered there but nobody counts it. */
  | { kind: 'stock'; variantId: string; model: string; from: number; to: number | null }
  | { kind: 'name'; productId: string; from: string; to: string }
  /** `categoryId` is null when there is no such category here yet. */
  | { kind: 'category'; productId: string; from: string; to: string; categoryId: string | null }
  | { kind: 'variant'; productId: string; model: string; add: SourceVariant }
  | { kind: 'variant'; productId: string; model: string; hide: string }
  | { kind: 'new'; source: SourceProduct; categoryFa: string; categoryId: string | null }
  | { kind: 'gone'; productId: string }
  | { kind: 'text'; productId: string }
)

/** The same name written joined, with a half-space or with a space. */
export const sameName = (text: string) => normalise(text).replaceAll(' ', '')

export const modelName = (options: Record<string, string>) => Object.values(options).join('، ') || 'تنها مدل'

const modelKey = (options: Record<string, string>) =>
  Object.entries(options)
    .map(([label, value]) => `${sameName(label)}=${sameName(value)}`)
    .sort()
    .join('|')

const plainText = (html: string) =>
  normalise(html.replace(/<[^>]*>/g, ' ').replace(/&(nbsp|zwnj);/g, ' ').replace(/&\w+;/g, ' ')).replaceAll(' ', '')

export function compare(source: SourceProduct[], products: OurProduct[], categories: OurCategory[]): Change[] {
  const changes: Change[] = []
  const findCategory = (nameFa: string) => categories.find((category) => sameName(category.nameFa) === sameName(nameFa))
  const ours = new Map(products.filter((product) => product.sourceSlug).map((product) => [product.sourceSlug!, product]))

  for (const theirs of source) {
    const mine = ours.get(theirs.sourceSlug)
    const categoryFa = theirs.categoriesFa[0] ?? ''
    if (!mine) {
      changes.push({ kind: 'new', product: theirs.nameFa, source: theirs, categoryFa, categoryId: findCategory(categoryFa)?.id ?? null })
      continue
    }
    ours.delete(theirs.sourceSlug)
    const product = mine.nameFa

    if (theirs.nameFa && theirs.nameFa !== mine.nameFa.trim()) {
      changes.push({ kind: 'name', product, productId: mine.id, from: mine.nameFa, to: theirs.nameFa })
    }
    if (categoryFa && !theirs.categoriesFa.some((name) => sameName(name) === sameName(mine.category.nameFa))) {
      changes.push({
        kind: 'category', product, productId: mine.id,
        from: mine.category.nameFa, to: categoryFa, categoryId: findCategory(categoryFa)?.id ?? null,
      })
    }
    if (plainText(theirs.descriptionHtml) !== plainText(mine.descriptionHtml)) {
      changes.push({ kind: 'text', product, productId: mine.id })
    }

    const left = new Map(mine.variants.map((variant) => [modelKey(variant.options), variant]))
    for (const variant of theirs.variants) {
      const key = modelKey(variant.options)
      const match = left.get(key)
      const model = modelName(variant.options)
      if (!match) {
        changes.push({ kind: 'variant', product, productId: mine.id, model, add: variant })
        continue
      }
      left.delete(key)
      if (match.priceToman !== variant.priceToman) {
        changes.push({ kind: 'price', product, variantId: match.id, model, from: match.priceToman, to: variant.priceToman })
      }
      const same = variant.stock === null ? match.stock > 0 : match.stock === variant.stock
      if (!same) changes.push({ kind: 'stock', product, variantId: match.id, model, from: match.stock, to: variant.stock })
    }
    for (const variant of left.values()) {
      if (variant.isActive) changes.push({ kind: 'variant', product, productId: mine.id, model: modelName(variant.options), hide: variant.id })
    }
  }

  for (const product of ours.values()) {
    if (product.isActive) changes.push({ kind: 'gone', product: product.nameFa, productId: product.id })
  }
  return changes
}
