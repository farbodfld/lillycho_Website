import 'server-only'
import { amounts, checkForCustomer, type Check } from '@/lib/ai/guard'
import { priceRange } from '@/lib/ai/products'
import { SAY } from '@/lib/ai/say'
import { from, inStock, readCatalogue, type Sold } from '@/lib/ai/window/tools'
import { db } from '@/lib/db'
import { formatToman } from '@/lib/format'
import { normalise } from '@/lib/search'

/** Checks every product an answer names against the shop as it is right now. */

const GONE = /ناموجود|موجود نیست|نداریم|نیست|تموم|تمام شد/
const NOTHING = /نداریم|نداره|پیدا نکردم|پیدا نشد|نیست|بیشتر|بالاتر|گرون/

/** Longer names first, so «قلب شکلاتی سورپرایز» is not also «قلب شکلاتی». */
function named<T extends { nameFa: string }>(answer: string, products: T[]): T[] {
  let left = normalise(answer)
  return [...products]
    .sort((a, b) => b.nameFa.length - a.nameFa.length)
    .filter(({ nameFa }) => {
      const name = normalise(nameFa)
      if (!left.includes(name)) return false
      left = left.replaceAll(name, '|')
      return true
    })
}

const priceLine = (item: Sold) => {
  const { from: low, to: high } = priceRange(item.variants)
  const price = low === high ? formatToman(low) : `از ${formatToman(low)} تا ${formatToman(high)}`
  return `${item.nameFa}: ${price}${inStock(item) ? '' : '، الان ناموجوده'}`
}

/** The amounts in an answer. A number inside a name is not one. */
const pricesIn = (answer: string, items: Sold[]) =>
  amounts(items.reduce((text, { nameFa }) => text.replaceAll(nameFa, ' '), answer)).filter((n) => n >= 10_000 && n < 1e9)

export async function checkAnswer(check: Check): Promise<string> {
  const answer = checkForCustomer(check)
  // One of the site's own sentences.
  if (answer !== check.answer) return answer

  const [catalogue, hidden] = await Promise.all([readCatalogue(), db.product.findMany({ where: { isActive: false }, select: { nameFa: true } })])
  const items = named(answer, catalogue)
  if (named(answer, [...hidden, ...catalogue]).some((one) => !('id' in one))) return SAY.unsure
  const { turn, said } = check
  turn.products = items.map((item) => item.slug)

  // A price next to a name has to be a price of that product, not of another one.
  if (items.length && !turn.cartChanged && !turn.draft) {
    const theirs = said.flatMap(amounts).flatMap((n) => [n, n * 1000])
    const right = new Set([...theirs, ...items.flatMap((item) => item.variants.map((variant) => variant.priceToman))])
    const wrong = pricesIn(answer, items).filter((n) => !right.has(n))
    if (wrong.length && !fromCart(check.results, wrong)) return items.map(priceLine).join('\n')
  }

  const notes = []
  const over = turn.budget && items.filter((item) => from(item) > turn.budget!.max)
  if (turn.budget && !turn.budget.fits && !NOTHING.test(normalise(answer))) notes.push(SAY.overBudget)
  else if (turn.budget?.fits && over?.length && !NOTHING.test(normalise(answer))) notes.push(SAY.someOverBudget)
  const gone = items.filter((item) => !inStock(item))
  const after = gone.length && !GONE.test(normalise(answer)) ? [`${gone.map((item) => item.nameFa).join(' و ')} الان ناموجوده.`] : []
  return [...notes, answer, ...after].join(' ')
}

/** A sum the cart gave earlier is right, although it is no single price. */
const fromCart = (results: string[], wrong: number[]) => {
  const sums = new Set(results.filter((result) => result.includes('cart_total_toman')).flatMap(amounts))
  return wrong.every((n) => sums.has(n))
}
