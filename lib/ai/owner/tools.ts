import 'server-only'
import { z } from 'zod'
import type { Staff } from '@/lib/admin/attempt'
import type { Target } from '@/lib/ai/codes'
import { withoutContacts } from '@/lib/ai/guard'
import { dayFa, daysOf, readyDay, startsAt } from '@/lib/ai/owner/days'
import { propose } from '@/lib/ai/owner/proposals'
import { describeForStaff, nameOf, priceRange, rank, type Listed } from '@/lib/ai/products'
import { defineTool, type Tool, type Turn } from '@/lib/ai/tool'
import { getStaff } from '@/lib/auth/dal'
import { db } from '@/lib/db'
import { statusLabelFa } from '@/lib/order-status'
import { getOrderDays } from '@/lib/settings'
import { isTestOrder } from '@/lib/shop/sales'

/**
 * What the owner's assistant can do: look things up, and write down a change
 * that waits for a yes. Nothing here changes the shop.
 */

/** Every tool asks the session itself whether this is staff. */
const staffTool = <S extends z.ZodObject>(spec: {
  name: string
  description: string
  input: S
  run(input: z.output<S>, turn: Turn, staff: Staff): Promise<object>
}): Tool =>
  defineTool({
    ...spec,
    async run(input, turn) {
      const staff = await getStaff()
      return staff ? spec.run(input, turn, staff) : { error: 'Not allowed.' }
    },
  })

async function readCatalogue(ids?: string[]): Promise<Listed[]> {
  const rows = await db.product.findMany({
    where: { ...(ids ? { id: { in: ids } } : {}), variants: { some: { isActive: true } } },
    include: {
      optionGroups: { orderBy: { sortOrder: 'asc' }, include: { values: { orderBy: { sortOrder: 'asc' } } } },
      variants: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } },
    },
    orderBy: { sortOrder: 'asc' },
  })
  return rows.map((row) => ({
    id: row.id,
    nameFa: row.isActive ? row.nameFa : `${row.nameFa} (پنهان)`,
    words: row.descriptionFa,
    minQuantity: row.minQuantity,
    optionGroups: row.optionGroups.map((group) => ({ label: group.label, values: group.values.map((value) => value.value) })),
    variants: row.variants.map(({ id, options, priceToman, stock }) => ({ id, options: (options ?? {}) as Record<string, string>, priceToman, stock })),
  }))
}

const BAD_CODE = { error: 'Nothing happened. This code was not given in this conversation. Call find_products first and use a code from the result.' }

/** The variants a code stands for, as they are now. */
async function readCode(code: string, turn: Turn) {
  const target: Target | null = turn.codes.read(code)
  const [product] = target ? await readCatalogue([target.productId]) : []
  const option = Object.entries(target?.option ?? {})
  const variants = product?.variants.filter(
    (variant) => (!target?.variantId || variant.id === target.variantId) && option.every(([label, value]) => variant.options[label] === value),
  )
  if (!product || !variants?.length) return null
  const chosen = target?.variantId && product.variants.length > 1 ? nameOf(variants[0].options) : option.map(([label, value]) => `${label} ${value}`).join('، ')
  return { product, variants, label: [product.nameFa, chosen].filter(Boolean).join('، ') }
}

const WAITS = "Nothing has changed yet. It waits for the owner's yes. Ask for it."
const DETAILED = 3
const code = (what: string) => z.string().describe(what)

const find = staffTool({
  name: 'find_products',
  description: 'Find products by name. Returns codes for the whole product, for one size or kind, and for every variant, with price in toman and stock.',
  input: z.object({ text: z.string().max(100).describe('Persian words from the name of one product, with its size or kind if the owner named it') }),
  async run({ text }, turn) {
    const found = rank(text, await readCatalogue())
    return { total: found.length, products: found.slice(0, 8).map((product, index) => describeForStaff(product, turn.codes, index < DETAILED)) }
  },
})

/** More than this between the cheapest and the dearest, and one price cannot be meant for all. */
const SAME_PRICE = 1.05

const proposePrice = staffTool({
  name: 'propose_price_change',
  description: 'Propose a price change. It waits for the yes of the owner.',
  input: z.object({
    code: code('Code of the product, of one size or kind, or of one variant'),
    mode: z.enum(['set', 'add', 'percent']).describe('set: new price in toman. add: toman to add, negative to lower. percent: percent to add, negative to lower.'),
    value: z.number().describe('Toman, or percent'),
  }),
  async run({ code: given, mode, value }, turn, staff) {
    const target = await readCode(given, turn)
    if (!target) return BAD_CODE
    const { variants, label, product } = target
    if (mode !== 'percent' && (Math.abs(value) < 1000 || !Number.isInteger(value))) {
      return { error: 'Nothing was proposed. value must be the full amount in toman: «۲۷۵ تومن» is 275000.' }
    }
    const now = priceRange(variants)
    if (mode === 'set' && now.to > now.from * SAME_PRICE) {
      return { error: `Nothing was proposed. These ${variants.length} variants have different prices, from ${now.from} to ${now.to} toman. Ask the owner which one is meant.` }
    }
    const next = (price: number) => (mode === 'set' ? value : mode === 'add' ? price + value : Math.round((price * (100 + value)) / 100 / 1000) * 1000)
    const after = Object.fromEntries(variants.map((variant) => [variant.id, next(variant.priceToman)]))
    if (Object.values(after).some((price) => price < 1000 || price > 1_000_000_000)) return { error: 'Nothing was proposed. The new price would be too low or too high.' }
    if (variants.every((variant) => after[variant.id] === variant.priceToman)) return { error: 'Nothing was proposed. This is already the price.' }

    const then = priceRange(Object.values(after).map((priceToman) => ({ priceToman })))
    const made = await propose(staff, turn.conversationId, {
      kind: 'price',
      content: { productId: product.id, label, variants: variants.length, mode, value, now, then },
      before: Object.fromEntries(variants.map((variant) => [variant.id, variant.priceToman])),
      after,
    })
    turn.proposals.push(made.id)
    return { status: WAITS, what: label, variants_that_would_change: variants.length, price_now_toman: now, price_after_toman: then }
  },
})

const proposeStock = staffTool({
  name: 'propose_stock_change',
  description: 'Propose a stock change of one variant. It waits for the yes of the owner.',
  input: z.object({
    code: code('Code of one variant, or of a product that has only one'),
    mode: z.enum(['set', 'add']).describe('set: the new count, for example when only 3 are left. add: how many were made, negative to take away.'),
    value: z.number().int().describe('Number of pieces'),
  }),
  async run({ code: given, mode, value }, turn, staff) {
    const target = await readCode(given, turn)
    if (!target) return BAD_CODE
    const { variants, label, product } = target
    if (variants.length > 1) return { error: `Nothing was proposed. This code stands for ${variants.length} variants. Use the code of one variant, or ask the owner which one.` }
    const [variant] = variants
    const stock = mode === 'set' ? value : variant.stock + value
    if (stock < 0 || stock > 100_000) return { error: `Nothing was proposed. The stock is ${variant.stock}, so it would become ${stock}.` }
    if (stock === variant.stock) return { error: 'Nothing was proposed. This is already the stock.' }
    const made = await propose(staff, turn.conversationId, {
      kind: 'stock',
      content: { productId: product.id, label, mode, value, now: variant.stock, then: stock },
      before: { [variant.id]: variant.stock },
      after: { [variant.id]: stock },
    })
    turn.proposals.push(made.id)
    return { status: WAITS, what: label, stock_now: variant.stock, stock_after: stock }
  },
})

const proposeIngredient = staffTool({
  name: 'propose_ingredient_price',
  description: 'Propose a new purchase price for a raw material, such as dark chocolate by the kilo. It waits for the yes of the owner.',
  input: z.object({
    ingredient: z.string().max(80).describe('Raw material, in Persian'),
    price_per_kg_toman: z.number().int().describe('Price of one kilogram in toman'),
  }),
  async run({ ingredient, price_per_kg_toman }, turn, staff) {
    if (price_per_kg_toman < 1000) return { error: 'Nothing was proposed. The price must be the full amount in toman: «۹۸۰ تومن» is 980000.' }
    const made = await propose(staff, turn.conversationId, { kind: 'ingredient', content: { ingredient, pricePerKgToman: price_per_kg_toman } })
    turn.proposals.push(made.id)
    return { status: WAITS, ingredient, price_per_kg_toman }
  },
})

interface OrderLine {
  variantId: string
  label: string
  quantity: number
  unitPriceToman: number
}
interface OrderContent {
  customerName: string
  city: string | null
  readyBy: string | null
  paidToman: number
  lines: OrderLine[]
  listTotalToman: number
}

const proposeOrder = staffTool({
  name: 'propose_order_line',
  description: 'Propose one line of an order that came in outside the site. For an order with several products call it once for each. It waits for the yes of the owner.',
  input: z.object({
    customer_name: z.string().max(80).describe('Name of the customer'),
    code: code('Code of the variant'),
    quantity: z.number().int().min(1).max(999).describe('How many'),
    paid_toman: z.number().int().describe('Total paid for the whole order in toman'),
    city: z.string().max(60).optional().describe('City'),
    ready_by: z.string().max(60).optional().describe('Day it has to be ready, in the words of the owner'),
  }),
  async run({ customer_name, code: given, quantity, paid_toman, city, ready_by }, turn, staff) {
    const target = await readCode(given, turn)
    if (!target) return BAD_CODE
    const { variants, label } = target
    if (variants.length > 1) return { error: `Nothing was proposed. This code stands for ${variants.length} variants. Use the code of one variant, or ask the owner which one.` }
    if (paid_toman < 1000) return { error: 'Nothing was proposed. paid_toman must be the full amount: «یک و نیم» is 1500000.' }
    const line: OrderLine = { variantId: variants[0].id, label, quantity, unitPriceToman: variants[0].priceToman }

    // Another line for the same person in the same message belongs to the same order.
    const open = await db.aiProposal.findMany({ where: { id: { in: turn.proposals }, kind: 'order', status: 'WAITING' } })
    const same = open.find((one) => (one.content as unknown as OrderContent).customerName === customer_name)
    const earlier = (same?.content as unknown as OrderContent | undefined)?.lines.filter((one) => one.variantId !== line.variantId) ?? []
    const lines = [...earlier, line]
    const content: OrderContent = {
      customerName: customer_name,
      city: city ?? null,
      readyBy: ready_by ?? null,
      paidToman: paid_toman,
      lines,
      listTotalToman: lines.reduce((sum, one) => sum + one.unitPriceToman * one.quantity, 0),
    }
    if (same) await db.aiProposal.update({ where: { id: same.id }, data: { content: { ...content } as never } })
    else turn.proposals.push((await propose(staff, turn.conversationId, { kind: 'order', content })).id)
    return {
      status: WAITS,
      customer: customer_name,
      lines: lines.map((one) => `${one.quantity} × ${one.label}`),
      paid_toman,
      price_list_total_toman: content.listTotalToman,
      difference_toman: paid_toman - content.listTotalToman,
      ...(paid_toman === content.listTotalToman ? {} : { note: 'The amount paid does not match the price list. Say so.' }),
    }
  },
})

const listOrders = staffTool({
  name: 'list_orders',
  description: 'List the paid orders that have to be made and delivered, earliest day first.',
  input: z.object({ period: z.enum(['today', 'tomorrow', 'this_week']).describe('Which days') }),
  async run({ period }, turn) {
    turn.reported = true
    const { from, to } = daysOf(period)
    const [days, orders] = await Promise.all([
      getOrderDays(),
      db.order.findMany({
        where: { status: { in: ['PAID', 'PREPARING'] } },
        select: { customerName: true, addressSnapshot: true, status: true, readyBy: true, paidAt: true, createdAt: true, items: { select: { productNameFa: true, optionsSnapshot: true, quantity: true } } },
        take: 300,
      }),
    ])
    const due = orders
      .map((order) => ({ order, day: readyDay(order, days.ready) }))
      // What is late still has to be made, so it is on today's list.
      .filter(({ day }) => day < to && (day >= from || period !== 'tomorrow'))
      .sort((a, b) => a.day.getTime() - b.day.getTime() || a.order.createdAt.getTime() - b.order.createdAt.getTime())
    return {
      period,
      total: due.length,
      orders: due.slice(0, 30).map(({ order, day }) => ({
        ready_by: dayFa(day),
        ...(day < daysOf('today').from ? { late: true } : {}),
        customer: withoutContacts(order.customerName),
        city: (order.addressSnapshot as { city?: string } | null)?.city ?? 'unknown',
        status: statusLabelFa(order.status),
        items: order.items.map((item) => [`${item.quantity} × ${item.productNameFa}`, nameOf((item.optionsSnapshot ?? {}) as Record<string, string>)].filter(Boolean).join('، ')),
      })),
    }
  },
})

const salesReport = staffTool({
  name: 'sales_report',
  description: 'Sales totals and best sellers, counted from the paid orders.',
  input: z.object({ period: z.enum(['today', 'this_week', 'this_month', 'last_month']).describe('Which days') }),
  async run({ period }, turn) {
    turn.reported = true
    const { from, to } = daysOf(period)
    const orders = await db.order.findMany({
      where: { status: { in: ['PAID', 'PREPARING', 'SHIPPED', 'DELIVERED'] }, paidAt: { gte: startsAt(from), lt: startsAt(to) } },
      select: { totalToman: true, payments: { select: { provider: true, status: true } }, items: { select: { productNameFa: true, quantity: true } } },
    })
    const real = orders.filter((order) => !isTestOrder(order.payments))
    const sold = new Map<string, number>()
    for (const { productNameFa, quantity } of real.flatMap((order) => order.items)) sold.set(productNameFa, (sold.get(productNameFa) ?? 0) + quantity)
    return {
      period,
      orders: real.length,
      total_toman: real.reduce((sum, order) => sum + order.totalToman, 0),
      best_sellers: [...sold].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, count]) => ({ name, sold: count })),
      ...(orders.length > real.length ? { test_orders_not_counted: orders.length - real.length } : {}),
    }
  },
})

export const ownerTools: Tool[] = [find, proposePrice, proposeStock, proposeIngredient, proposeOrder, listOrders, salesReport]
