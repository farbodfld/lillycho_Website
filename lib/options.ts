import { firstAvailable, type OptionGroup, type Variant } from '@/lib/catalog-types'

/** Choosing between a product's variants, the same way everywhere. */

export type Choice = Record<string, string>

const matches = (variant: Variant, choice: Choice) =>
  Object.entries(choice).every(([label, value]) => variant.options[label] === value)

export const variantFor = (variants: Variant[], choice: Choice) =>
  variants.find((variant) => matches(variant, choice))

export const firstChoice = (variants: Variant[]): Choice => firstAvailable(variants)?.options ?? {}

/** The choice made in the groups above this one, which it must agree with. */
const above = (groups: OptionGroup[], choice: Choice, label: string): Choice =>
  Object.fromEntries(
    groups.slice(0, groups.findIndex((group) => group.label === label)).map((group) => [group.label, choice[group.label]]),
  )

export const isAvailable = (variants: Variant[], groups: OptionGroup[], choice: Choice, label: string, value: string) =>
  variants.some((variant) => variant.stock > 0 && matches(variant, { ...above(groups, choice, label), [label]: value }))

/** Keeps the rest of the choice when it can still be had, else moves to what can. */
export function choose(variants: Variant[], groups: OptionGroup[], choice: Choice, label: string, value: string): Choice {
  const wanted = { ...choice, [label]: value }
  if ((variantFor(variants, wanted)?.stock ?? 0) > 0) return wanted
  const possible = variants.filter(
    (variant) => variant.stock > 0 && matches(variant, { ...above(groups, choice, label), [label]: value }),
  )
  return firstAvailable(possible)?.options ?? wanted
}
