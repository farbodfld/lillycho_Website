import 'server-only'
import { z } from 'zod'
import { contact } from '@/data/site'
import { describeForCustomer, nameOf, rank, variantsForCustomer, type Listed } from '@/lib/ai/products'
import { defineTool, type Tool, type Turn } from '@/lib/ai/tool'
import { currentShopper } from '@/lib/cart'
import { getProducts } from '@/lib/catalog'
import type { Product } from '@/lib/catalog-types'
import { db } from '@/lib/db'
import { formatTehran } from '@/lib/format'
import { addToCart, readCart } from '@/lib/shop/cart'

/**
 * What a customer's assistant can do: look, read, fill that visitor's own cart
 * and prepare a draft. Who is asking comes from the session, every time.
 */

export type Sold = Listed & { slug: string; product: Product }

export async function readCatalogue(): Promise<Sold[]> {
  const products = await getProducts()
  const ids = new Map((await db.product.findMany({ select: { id: true, slug: true } })).map((row) => [row.slug, row.id]))
  return products.map((product) => ({
    id: ids.get(product.slug) ?? product.slug,
    slug: product.slug,
    nameFa: product.nameFa,
    words: [product.descriptionFa, product.categoryNameFa, product.facts.tasteFa, product.facts.typeFa, ...product.facts.occasionsFa].filter(Boolean).join(' '),
    minQuantity: product.minQuantity,
    optionGroups: product.options ?? [],
    variants: product.variants ?? [],
    product,
  }))
}

const BAD_CODE = { error: 'Nothing happened. This code was not given in this conversation. Search first and use a code from the result.' }

async function readCode(code: string, turn: Turn): Promise<{ item: Sold; variantId?: string } | null> {
  const target = turn.codes.read(code)
  const item = target && (await readCatalogue()).find((one) => one.id === target.productId)
  if (!item) return null
  const only = item.variants.length === 1 ? item.variants[0].id : undefined
  return { item, variantId: item.variants.some((variant) => variant.id === target?.variantId) ? target?.variantId : only }
}

export const inStock = (item: Sold) => item.variants.some((variant) => variant.stock > 0)
/** The lowest price somebody can pay today. */
export const from = (item: Sold) => Math.min(...(inStock(item) ? item.variants.filter((variant) => variant.stock > 0) : item.variants).map((variant) => variant.priceToman))
const SHOWN = 8

const search = defineTool({
  name: 'search_products',
  description: 'Search the shop. Returns names, codes, prices in toman, stock and options.',
  input: z.object({
    text: z.string().max(100).optional().describe('Persian words to look for: a product, a taste, a colour'),
    occasion: z.string().max(60).optional().describe('Occasion or kind of person, in Persian'),
    max_price_toman: z.number().int().optional().describe('Highest price in toman'),
    in_stock_only: z.boolean().optional().describe('Only products that can be bought now'),
  }),
  async run({ text, occasion, max_price_toman: max, in_stock_only: onlyNow }, turn) {
    if (max !== undefined && max < 1000) return { error: 'max_price_toman must be the full amount: «۸۰۰ تومن» is 800000.' }
    const catalogue = await readCatalogue()
    const all = catalogue.filter((item) => !onlyNow || inStock(item))
    const words = [text, occasion].filter(Boolean).join(' ')
    const now = words ? rank(words, all) : all
    // What is sold out still exists: «نداریم» alone would be wrong.
    const gone = onlyNow && words && !now.length ? rank(words, catalogue) : []
    const matched = now.length ? now : gone
    // «برای مامانم» matches no word of a product, but the customer still wants to see something.
    const vague = words !== '' && matched.length === 0
    const list = vague ? all.filter((item) => !item.product.isDigital && inStock(item)) : matched
    const fits = max === undefined ? list : list.filter((item) => from(item) <= max)
    const sorted = [...fits.filter(inStock), ...fits.filter((item) => !inStock(item))]
    if (max !== undefined) turn.budget = { max, fits: sorted.length > 0 }
    const show = (items: Sold[]) => items.slice(0, SHOWN).map((item) => describeForCustomer(item, turn.codes))
    if (max !== undefined && !sorted.length && list.length) {
      const cheapest = (list.some(inStock) ? list.filter(inStock) : list).sort((a, b) => from(a) - from(b)).slice(0, 3)
      return { total: 0, note: 'Nothing fits this budget. Say so first, then name the cheapest.', cheapest: show(cheapest) }
    }
    return {
      total: sorted.length,
      ...(vague ? { note: 'No product has these words. These can be bought now; suggest what suits the wish, or say the shop does not have it.' } : {}),
      ...(gone.length ? { note: 'The shop has these, but all are out of stock now. Name them and say so.' } : {}),
      products: show(sorted),
    }
  },
})

const read = defineTool({
  name: 'read_product',
  description: 'Read one product: the code, price in toman and stock of every variant, sizes, and what is known about it.',
  input: z.object({ code: z.string().describe('Code of the product') }),
  async run({ code }, turn) {
    const found = await readCode(code, turn)
    if (!found) return BAD_CODE
    const { item } = found
    const { facts, pieceCount, descriptionFa } = item.product
    return {
      ...describeForCustomer(item, turn.codes),
      variants: variantsForCustomer(item, turn.codes),
      description: descriptionFa.slice(0, 500),
      ...(pieceCount ? { pieces: pieceCount } : {}),
      ...(facts.sizeFa ? { size: facts.sizeFa } : {}),
      ...(facts.storageFa ? { storage: facts.storageFa } : {}),
      ingredients: facts.ingredientsFa ?? 'unknown',
      allergens: `unknown, ask the shop: ${contact.phone}`,
    }
  },
})

const add = defineTool({
  name: 'add_to_cart',
  description: 'Put one variant in the cart of the customer.',
  input: z.object({
    code: z.string().describe('Code of the variant the customer chose'),
    quantity: z.number().int().min(1).max(99).describe('How many'),
  }),
  async run({ code, quantity }, turn) {
    const found = await readCode(code, turn)
    if (!found) return BAD_CODE
    const { item, variantId } = found
    if (!variantId) {
      return { error: 'Nothing was added. This product has several variants. Ask the customer which one.', options: describeForCustomer(item, turn.codes).options }
    }
    const shopper = await currentShopper({ remember: true })
    const lines = (await readCart(shopper)).lines
    const already = lines.filter((line) => line.productSlug === item.slug).reduce((sum, line) => sum + line.quantity, 0)
    if (already + quantity < item.minQuantity) return { error: `Nothing was added. The minimum quantity is ${item.minQuantity}. Tell the customer and ask.` }
    const variant = item.variants.find((one) => one.id === variantId)!
    const here = lines.find((line) => line.variantId === variantId)?.quantity ?? 0
    if (variant.stock < here + quantity) return { error: `Nothing was added. Only ${variant.stock} in stock.` }

    const added = await addToCart(shopper, { variantId, quantity })
    if (!added.ok) return { error: `Nothing was added. ${added.message}` }
    turn.cartChanged = true
    return {
      status: 'added to the cart',
      name: item.nameFa,
      variant: nameOf(variant.options),
      quantity,
      price_of_these_toman: variant.priceToman * quantity,
      cart_total_toman: added.data.subtotalToman,
    }
  },
})

const pastOrders = defineTool({
  name: 'find_past_orders',
  description: 'Find earlier orders of this customer, at today\'s price and stock.',
  input: z.object({ hint: z.string().max(200).describe('What the customer remembers about it') }),
  async run(_, turn) {
    const { userId } = await currentShopper()
    if (!userId) return { signed_in: false, note: 'Earlier orders can only be seen after signing in. Say so in one sentence.' }
    const orders = await db.order.findMany({
      where: { userId, status: { in: ['PAID', 'PREPARING', 'SHIPPED', 'DELIVERED'] } },
      select: { createdAt: true, items: { select: { productSlug: true, productNameFa: true, optionsSnapshot: true, variantId: true, quantity: true } } },
      orderBy: { createdAt: 'desc' },
      take: 10,
    })
    const catalogue = await readCatalogue()
    return {
      signed_in: true,
      orders: orders.map((order) => ({
        when: formatTehran(order.createdAt, { month: 'long', year: 'numeric' }),
        items: order.items.map((line) => {
          const item = catalogue.find((one) => one.slug === line.productSlug)
          const variant = item?.variants.find((one) => one.id === line.variantId)
          const label = [line.productNameFa, nameOf((line.optionsSnapshot ?? {}) as Record<string, string>)].filter(Boolean).join('، ')
          if (!item || !variant) return `${label} | ${line.quantity} pieces | no longer sold`
          const code = turn.codes.give({ productId: item.id, variantId: variant.id })
          // Grouped, because the model drops a zero when it copies a bare number here.
          return `${code}: ${label} | ${line.quantity} pieces | today ${variant.priceToman.toLocaleString('en-US')} toman | ${variant.stock > 0 ? 'in stock' : 'out of stock'}`
        }),
      })),
    }
  },
})

const customOrder = defineTool({
  name: 'start_custom_order',
  description: 'Save a draft of a custom-made order for the workshop.',
  input: z.object({
    wish: z.string().max(400).describe('What it should be, in one short Persian sentence'),
    shape: z.string().max(80).optional().describe('Shape, in Persian'),
    text_on_product: z.string().max(120).optional().describe('Text to write on it'),
    occasion: z.string().max(60).optional().describe('Occasion'),
    budget_toman: z.number().int().optional().describe('Budget in toman'),
    needed_by: z.string().max(60).optional().describe('Date it is needed, in the words of the customer'),
  }),
  async run(input, turn) {
    if (input.budget_toman !== undefined && input.budget_toman < 1000) return { error: 'budget_toman must be the full amount: «یک و نیم» is 1500000.' }
    turn.draft = { kind: 'custom', ...input }
    return { status: 'saved as a draft, not sent yet. The workshop has to confirm the price and the date.', draft: input }
  },
})

const storyBox = defineTool({
  name: 'draft_story_box',
  description: 'Save a draft of a gift box that tells the story of the customer with products of the shop.',
  input: z.object({
    story_summary: z.string().max(400).describe('The story in one or two sentences'),
    codes: z.array(z.string()).min(1).max(8).describe('Codes of the products in the box, all in stock'),
  }),
  async run({ story_summary, codes }, turn) {
    const found = await Promise.all(codes.map((code) => readCode(code, turn)))
    if (found.some((one) => !one)) return BAD_CODE
    const items = found.map((one) => one!.item)
    const gone = items.filter((item) => !inStock(item))
    if (gone.length) return { error: `Nothing was saved. Out of stock: ${gone.map((item) => item.nameFa).join('، ')}. Choose others.` }
    turn.draft = { kind: 'story-box', story_summary, products: items.map((item) => item.slug) }
    return { status: 'saved as a draft. The shop owner has to approve it.', items: items.map((item) => item.nameFa) }
  },
})

export const windowTools: Tool[] = [search, read, add, pastOrders, customOrder, storyBox]
