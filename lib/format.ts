/**
 * Persian number and price formatting.
 *
 * Every user-facing number on the site goes through here: prices, counts,
 * quantities, dates. Latin digits appear only in code and in `tel:`/`wa.me`
 * URLs, never in rendered copy.
 */

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'] as const

/** '1,260,000' -> '۱,۲۶۰,۰۰۰' */
export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)])
}

/** '۱۲۳' and '١٢٣' -> '123' */
export function toLatinDigits(input: string): string {
  return input.replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) & 15))
}

/** 1260000 -> '۱,۲۶۰,۰۰۰' */
export function formatNumber(value: number): string {
  return toPersianDigits(value.toLocaleString('en-US'))
}

/** 1260000 -> '۱,۲۶۰,۰۰۰ تومان' */
export function formatToman(value: number): string {
  return `${formatNumber(value)} تومان`
}

/**
 * Variant products price as a range. The source shop shows the lowest variant,
 * so the site says «از …» rather than implying one fixed price.
 */
export function formatPrice(priceToman: number, priceMaxToman?: number): string {
  if (priceMaxToman && priceMaxToman > priceToman) {
    return `از ${formatToman(priceToman)}`
  }
  return formatToman(priceToman)
}
