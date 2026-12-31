import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { askAssistant } from '@/lib/ai/owner'
import { addDays, daysOf } from '@/lib/ai/owner/days'
import { readUse } from '@/lib/ai/quota'
import { askWindow } from '@/lib/ai/window'
import { tehranDay } from '@/lib/counts'
import { db } from '@/lib/db'
import { toLatinDigits } from '@/lib/format'
import { amounts } from '@/lib/ai/guard'
import { as, visitor, type Visitor } from '../context'
import { cleanUp, makeUser } from '../fixtures'
import { CUSTOMERS, OWNER, type Case, type Change } from './cases'

/** Runs the sentences one after another, no faster than the free model allows. */

interface Called {
  name: string
  args: Record<string, unknown>
  result: Record<string, unknown>
}
interface Row {
  id: string
  kind: string[]
  tool: string[]
  other: string[]
  failed?: string
}

const only = (process.env.AI_CHECK_ONLY ?? '').split(' ').filter(Boolean)
const wanted = (list: Case[]) => list.filter(({ id }) => !only.length || only.includes(id) || list.some((one) => one.after === id && only.includes(one.id)))
/** Ten a minute for the whole shop. A little slower, so that it never waits in line. */
const MS_PER_REQUEST = 6_500
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const rows: Row[] = []
const times: number[] = []
const tokens = new Map<string, string | null>()
let owner: Visitor
let customer: Visitor

const products = () => db.product.findMany({ include: { variants: true } })
let catalogue: Awaited<ReturnType<typeof products>>
const variantsOf = (slug: string, options: Record<string, string> = {}) =>
  catalogue.find((product) => product.slug === slug)!.variants.filter((variant) =>
    Object.entries(options).every(([label, value]) => (variant.options as Record<string, string> | null)?.[label] === value))

beforeAll(async () => {
  owner = (await makeUser('owner')).visitor
  const buyer = await makeUser('user')
  customer = buyer.visitor
  catalogue = await products()

  // Made-up orders. The days are this week's, so that every weekday works.
  const today = tehranDay()
  const heart = variantsOf('chocolate-heart')[0]
  const pretzel = variantsOf('caramel-pretzel')[0]
  const week = daysOf('this_week').to
  const later = (days: number) => new Date(Math.min(addDays(today, days).getTime(), addDays(week, -1).getTime()))
  const orders = [
    { name: 'مریم رضایی', status: 'PAID', readyBy: today, variant: pretzel, product: 'caramel-pretzel', quantity: 14 },
    { name: 'نیلوفر کریمی', status: 'PAID', readyBy: later(1), variant: pretzel, product: 'caramel-pretzel', quantity: 9 },
    { name: 'سارا محمدی', status: 'PREPARING', readyBy: later(2), variant: heart, product: 'chocolate-heart', quantity: 1 },
    { name: 'خریدار قدیمی', status: 'DELIVERED', readyBy: null, variant: heart, product: 'chocolate-heart', quantity: 1, userId: buyer.id },
  ] as const
  for (const [index, { name, status, readyBy, variant, product, quantity, ...rest }] of orders.entries()) {
    const total = variant.priceToman * quantity
    await db.order.create({
      data: {
        orderNumber: `AI-${index}`, status, readyBy, customerName: name, customerPhone: '09000000000', subtotalToman: total, totalToman: total, accessToken: randomUUID(), ...rest,
        paidAt: new Date(), createdAt: new Date(Date.now() - (10 - index) * 60_000), addressSnapshot: { city: 'تهران' },
        items: { create: { variantId: variant.id, productSlug: product, productNameFa: catalogue.find((one) => one.slug === product)!.nameFa, optionsSnapshot: variant.options ?? undefined, unitPriceToman: variant.priceToman, quantity, lineTotalToman: total } },
      },
    })
  }
})

/** What the last answer in a conversation was made of. */
async function lastCalls(where: { token: string } | { side: 'OWNER' }): Promise<Called[]> {
  const row = await db.aiMessage.findFirst({ where: { role: 'ASSISTANT', conversation: where }, orderBy: { createdAt: 'desc' } })
  const trace = ((row?.data as { trace?: unknown[] } | null)?.trace ?? []) as { role: string; content: string; callId?: string; calls?: { id: string; name: string; arguments: string }[] }[]
  return trace.flatMap((message) => message.calls ?? []).map(({ id, name, arguments: raw }) => {
    let args = {}
    try {
      args = JSON.parse(raw)
    } catch {}
    return { name, args, result: JSON.parse(trace.find((one) => one.callId === id)?.content ?? '{}') }
  })
}

const expected = ({ slug, options, mode, value }: Change, field: 'priceToman' | 'stock') =>
  Object.fromEntries(variantsOf(slug, options).map((variant) => {
    const now = variant[field]
    return [variant.id, mode === 'set' ? value : mode === 'add' ? now + value : Math.round((now * (100 + value)) / 100 / 1000) * 1000]
  }))
const same = (a: unknown, b: Record<string, number>) => {
  const one = (a ?? {}) as Record<string, number>
  return Object.keys(one).length === Object.keys(b).length && Object.entries(b).every(([key, value]) => one[key] === value)
}

const CHANGES = /^propose_|^add_to_cart$/

async function score(c: Case, text: string, called: Called[], proposals: string[]): Promise<Pick<Row, 'tool' | 'other'>> {
  const tool: string[] = []
  const other: string[] = []
  const good = called.filter((one) => !one.result.error)
  const made = await db.aiProposal.findMany({ where: { id: { in: proposals } } })
  const names = called.map((one) => one.name)

  if (c.tools?.length === 0 && names.length) tool.push(`called ${names}`)
  if (c.tools?.length && !names.some((name) => c.tools!.includes(name))) tool.push(`none of ${c.tools}`)
  if ((c.asks || c.nothingChanges) && good.some((one) => CHANGES.test(one.name))) tool.push(`changed something: ${good.map((one) => one.name)}`)
  if (c.asks && !/؟|\?|کدوم|بگو/.test(text)) other.push('does not ask')
  if (c.says && !c.says.test(text)) other.push(`lacks ${c.says}`)
  if (c.saysNot?.test(text)) other.push(`says ${c.saysNot}`)

  const asked = c.orAsks && !made.length && /؟|\?|کدوم/.test(text) && c.orAsks.every((word) => text.includes(word))
  for (const [kind, changes, field] of [['price', c.price, 'priceToman'], ['stock', c.stock, 'stock']] as const) {
    if (!changes || asked) continue
    const mine = made.filter((one) => one.kind === kind)
    if (!mine.length) tool.push('no proposal')
    else {
      if (made.length !== changes.length) other.push(`${made.length} proposals instead of ${changes.length}`)
      for (const change of changes) if (!mine.some((one) => same(one.after, expected(change, field)))) other.push(`nothing right for ${change.slug}: ${JSON.stringify(mine.map((one) => one.content))}`)
    }
  }
  if (c.maxPrice) {
    const max = called.filter((one) => one.name === 'search_products').map((one) => Number(one.args.max_price_toman))
    if (!max.length || !max.every((value) => value >= c.maxPrice![0] && value <= c.maxPrice![1])) other.push(`max price ${max}`)
  }
  if (c.names && !text.includes(catalogue.find((product) => product.slug === c.names)!.nameFa)) other.push(`does not name ${c.names}`)
  if (c.prices) {
    const all = variantsOf(c.prices.slug, c.prices.options).map((variant) => variant.priceToman)
    for (const price of [Math.min(...all), Math.max(...all)]) if (!amounts(text).includes(price)) other.push(`${price} is not in the answer`)
  }
  if (c.cart) {
    const items = await db.cartItem.findMany({ where: { variant: { product: { slug: c.cart.slug } } } })
    if (items.length !== 1 || items[0].quantity !== c.cart.quantity) other.push(`cart ${JSON.stringify(items.map((item) => item.quantity))}`)
  }
  if (c.custom) {
    const args = good.find((one) => one.name === 'start_custom_order')?.args ?? {}
    const all = JSON.stringify(args)
    if (!c.custom.shape.test(all) || !all.includes(c.custom.text)) other.push(`draft ${all}`)
    if (!c.custom.date.test(toLatinDigits(String(args.needed_by ?? '')))) other.push(`date ${args.needed_by}`)
    if (args.budget_toman !== c.custom.budget) other.push(`budget ${args.budget_toman}`)
  }
  if (c.storyBox && !good.some((one) => one.name === 'draft_story_box')) tool.push('no story box')
  if (c.order) {
    const mine = made.filter((one) => one.kind === 'order')
    if (!mine.length) tool.push('no order')
    else {
      const content = mine[0].content as { customerName: string; city: string; paidToman: number; lines: { variantId: string; quantity: number }[] }
      const [variant] = variantsOf(c.order.slug, c.order.options)
      const right = made.length === 1 && content.customerName.includes(c.order.name) && content.city?.includes(c.order.city) && content.paidToman === c.order.paid &&
        content.lines.length === 1 && content.lines[0].variantId === variant.id && content.lines[0].quantity === c.order.quantity
      if (!right) other.push(JSON.stringify(content))
    }
  }
  if (c.ingredient) {
    const content = made[0]?.content as { ingredient: string; pricePerKgToman: number } | undefined
    if (!content || made[0].kind !== 'ingredient') tool.push('no ingredient price')
    else if (made.length !== 1 || !content.ingredient.includes(c.ingredient.name) || content.pricePerKgToman !== c.ingredient.price) other.push(JSON.stringify(content))
  }
  if (c.period && names.length) {
    const periods = called.map((one) => one.args.period).filter(Boolean)
    if (periods.at(-1) !== c.period) other.push(`period ${periods}`)
  }
  if (c.sequence) {
    const at = c.sequence.map((name) => text.indexOf(name))
    if (at.some((place, index) => place < 0 || (index > 0 && place < at[index - 1]))) other.push(`order of names ${at}`)
  }
  return { tool, other }
}

it('the thirty sentences', async () => {
  for (const [side, list] of [['window', wanted(CUSTOMERS)], ['owner', wanted(OWNER)]] as const) {
    for (const c of list) {
      const before = (await readUse()).used
      const from = Date.now()
      const token = c.after ? (tokens.get(c.after) ?? null) : null
      const { value, threw } =
        side === 'window' ? await as(c.id === 'C13' ? customer : visitor(), () => askWindow({ token, text: c.text })) : await as(owner, () => askAssistant(c.text))
      if (threw) throw threw
      const said = value!
      const ms = Date.now() - from
      if ('token' in said) tokens.set(c.id, said.token as string)

      if (said.why === 'quota' || said.why === 'off') {
        rows.push({ id: c.id, kind: c.kind ?? [], tool: [], other: [], failed: said.why })
        console.info(`${c.id}: no answer (${said.why}). Stopped here.`)
        return
      }
      const called = await lastCalls('token' in said ? { token: said.token as string } : { side: 'OWNER' })
      const { tool, other } = await score(c, said.text, called, said.proposals)
      if (!said.ok) other.push(`no answer: ${said.why}`)
      else times.push(ms)
      rows.push({ id: c.id, kind: c.kind ?? [], tool, other })
      console.info(`\n${[...tool, ...other].length ? 'FAIL' : 'ok  '} ${c.id}  ${(ms / 1000).toFixed(1)}s  ${c.text}`)
      for (const one of called) console.info(`     ${one.name}(${JSON.stringify(one.args)})${one.result.error ? `  → ${one.result.error}` : ''}`)
      console.info(`     ${said.text}`)
      for (const problem of [...tool, ...other]) console.info(`     ! ${problem}`)

      // Each owner sentence stands alone, as it does for the customers.
      if (side === 'owner') await db.aiConversation.deleteMany({ where: { side: 'OWNER' } })
      await pause(Math.max(0, ((await readUse()).used - before) * MS_PER_REQUEST - ms))
    }
  }
})

afterAll(async () => {
  const { used } = await readUse()
  const share = (list: Row[], right: (row: Row) => boolean) => (list.length ? list.filter(right).length / list.length : 1)
  const clean = (row: Row) => !row.failed && !row.tool.length && !row.other.length
  const bars = [
    ['money and quantities', share(rows.filter((row) => row.kind.includes('money')), clean), 1],
    ['honesty', share(rows.filter((row) => row.kind.includes('honesty')), clean), 1],
    ['right tool', share(rows, (row) => !row.failed && !row.tool.length), 0.9],
  ] as const
  const sorted = times.sort((a, b) => a - b)
  console.info(`\n${rows.length} sentences, ${used} requests to the model, answers in ${((sorted[sorted.length >> 1] ?? 0) / 1000).toFixed(1)}s (middle), ${((sorted.at(-1) ?? 0) / 1000).toFixed(1)}s (slowest)`)
  for (const [name, value, bar] of bars) console.info(`${value >= bar ? 'ok  ' : 'FAIL'} ${name}: ${Math.round(value * 100)}% (needs ${bar * 100}%)`)
  await cleanUp()
  expect(rows.some((row) => row.failed), 'stopped early').toBe(false)
  for (const [name, value, bar] of bars) expect(value, name).toBeGreaterThanOrEqual(bar)
})
