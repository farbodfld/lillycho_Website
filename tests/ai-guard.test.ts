import { readFileSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { Codes } from '@/lib/ai/codes'
import { amounts, checkForCustomer, checkForOwner, saysDone, strangeAmounts, withoutContacts } from '@/lib/ai/guard'
import { aiConfig, withoutMarker } from '@/lib/ai/model'
import { daysOf, readyDay } from '@/lib/ai/owner/days'
import { ownerTools } from '@/lib/ai/owner/tools'
import { SAY } from '@/lib/ai/say'
import { defineTool, type Turn } from '@/lib/ai/tool'
import { windowTools } from '@/lib/ai/window/tools'

/** What the AI's code decides without a database or a model. */

const turn = (extra: Partial<Turn> = {}): Turn => ({
  conversationId: 'c', codes: new Codes(), proposals: [], draft: null, cartChanged: false, budget: null, reported: false, products: [], ...extra,
})
const customer = (answer: string, extra: { asked?: string; results?: string[]; turn?: Turn } = {}) =>
  checkForCustomer({ answer, asked: extra.asked ?? 'سلام', said: [extra.asked ?? 'سلام'], results: extra.results ?? [], turn: extra.turn ?? turn() })
const owner = (answer: string, extra: { said?: string; results?: string[]; turn?: Turn } = {}) =>
  checkForOwner({ answer, asked: extra.said ?? '', said: [extra.said ?? ''], results: extra.results ?? [], turn: extra.turn ?? turn() })

describe('the connection', () => {
  const env = { AI_BASE_URL: 'https://console.paasta.cloud/api/ai/v1/', AI_API_KEY: 'k', AI_MODEL: 'x:free' }
  it('is off when anything is missing', () => {
    for (const name of Object.keys(env)) expect(aiConfig({ ...env, [name]: ' ' })).toEqual({ problem: 'missing' })
  })
  it('never uses a model that costs money', () => expect(aiConfig({ ...env, AI_MODEL: 'x' })).toEqual({ problem: 'paid' }))
  it('does not send the key over plain http', () => expect(aiConfig({ ...env, AI_BASE_URL: 'http://example.com/v1' })).toEqual({ problem: 'address' }))
  it('knows its address', () => expect(aiConfig(env)).toMatchObject({ url: 'https://console.paasta.cloud/api/ai/v1/chat/completions', model: 'x:free' }))
  it('drops the empty thinking marker', () => expect(withoutMarker('<|channel>thought\n<channel|>سلام')).toBe('سلام'))
})

describe('what is sent', () => {
  it.each([
    ['شماره‌م ۰۹۱۲ ۳۴۵ ۶۷ ۸۹ هست', '۰۹۱۲'], ['+98 912-345-6789', '912'], ['کارت 6037-9911-2233-4455', '6037'],
    ['a.b@example.com', 'example'], ['https://lillycho.ir/order/LC-1?key=abc', 'abc'], ['ببین /order/LC-ABC123?t=secret', 'secret'],
  ])('leaves out contacts: %s', (text, secret) => expect(withoutContacts(text)).not.toContain(secret))
  it('keeps prices and dates', () => {
    const text = 'بودجه‌م ۱,۵۰۰,۰۰۰ تومانه برای ۱۰ بهمن ۱۴۰۵'
    expect(withoutContacts(text)).toBe(text)
  })
})

describe('tools', () => {
  it('have flat fields only', () => {
    for (const { parameters } of [...ownerTools, ...windowTools]) {
      for (const field of Object.values((parameters as { properties: Record<string, { type: string; items?: { type: string } }> }).properties)) {
        expect(['string', 'integer', 'number', 'boolean', 'array']).toContain(field.type)
        if (field.type === 'array') expect(field.items).toEqual({ type: 'string' })
      }
    }
  })
  it('refuse a nested field when they are defined', () => {
    const nested = () => defineTool({ name: 'x', description: '', input: z.object({ options: z.object({ a: z.string() }) }), run: async () => ({}) })
    expect(nested).toThrow('not flat')
  })
  it('treat empty and broken arguments as lost', async () => {
    let ran = 0
    const tool = defineTool({ name: 'x', description: '', input: z.object({ n: z.number() }), run: async () => ({ ran: ++ran }) })
    for (const raw of ['{}', '', '{"n":', '[]', '{"n":null}']) expect(await tool.run(raw, turn())).toMatchObject({ empty: true })
    expect(ran).toBe(0)
    expect(await tool.run('{"n":"۲۷۵,۰۰۰"}', turn())).toEqual({ result: { ran: 1 } })
  })
  it('only know codes they handed out', () => {
    const codes = new Codes()
    const code = codes.give({ productId: 'p', variantId: 'v' })
    expect(codes.give({ productId: 'p', variantId: 'v' })).toBe(code)
    expect(new Codes(JSON.parse(JSON.stringify(codes))).read(' M۱ ')).toEqual({ productId: 'p', variantId: 'v' })
    expect(codes.read('m2')).toBeNull()
    expect(codes.read('__proto__')).toBeNull()
  })
})

describe('the two sides', () => {
  const root = resolve(__dirname, '..')
  const file = (from: string, name: string) => {
    const base = name.startsWith('@/') ? join(root, name.slice(2)) : resolve(dirname(from), name)
    return [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts')].find((path) => /\.tsx?$/.test(path) && existsSync(path))
  }
  function reach(start: string) {
    const seen = new Set<string>()
    const walk = (path: string) => {
      if (seen.has(path)) return
      seen.add(path)
      for (const [, name] of readFileSync(path, 'utf8').matchAll(/(?:from|import)\s*\(?\s*'([@.][^']+)'/g)) {
        const next = file(path, name)
        if (next) walk(next)
      }
    }
    walk(join(root, start))
    return [...seen].map((path) => path.slice(root.length + 1).replaceAll('\\', '/'))
  }
  it('no file behind the customer side leads to staff tools or staff changes', () => {
    const files = reach('lib/ai/window/index.ts')
    expect(files).toContain('lib/ai/window/tools.ts')
    expect(files).toContain('lib/shop/cart.ts')
    expect(files.filter((path) => /^lib\/(ai\/owner|admin)\/|^app\/actions\/admin/.test(path))).toEqual([])
  })
  it('the check itself would notice', () => expect(reach('lib/ai/owner/index.ts')).toContain('lib/admin/variants.ts'))
  it('share no tool that writes', () => {
    const names = windowTools.map((tool) => tool.name)
    expect(names.filter((name) => ownerTools.some((tool) => tool.name === name))).toEqual([])
    expect(names.some((name) => name.startsWith('propose'))).toBe(false)
  })
})

describe('the owner sees the state, not the claim', () => {
  const waiting = turn({ proposals: ['p'] })
  it.each(['ثبت شد!', 'قیمتش رو عوض کردم.', 'انجام شد ✅', 'قیمت‌ها رو تغییر دادم', 'ثبتش کردم'])('replaces «%s»', (answer) => {
    expect(owner(answer, { turn: waiting })).toBe(SAY.waits)
    expect(owner(answer)).toBe(SAY.nothingDone)
  })
  it.each(['از ۲۵۰,۰۰۰ به ۲۷۵,۰۰۰ تومان بشه؟ ثبتش کنم؟', 'قیمتش عوض بشه؟'])('keeps «%s»', (answer) =>
    expect(owner(answer, { turn: waiting, results: ['250000 275000'] })).toBe(answer))
  it('may say what a report says', () => {
    const answer = 'این ماه ۳ سفارش ثبت شد.'
    expect(owner(answer, { turn: turn({ reported: true }) })).toBe(answer)
    expect(saysDone('ثبت کردم', false, true)).toBe(true)
  })
  it('hears no figure that no tool gave', () => expect(owner('این ماه ۴۰,۰۰۰,۰۰۰ تومان فروختی', { results: ['38650000'] })).toBe(SAY.unsure))
})

describe('the customer is not misled', () => {
  const allergic = 'خواهرم به بادوم حساسیت شدید داره، کدومش امنه؟'
  it.each(['خرس شکلاتی براش امنه.', 'نمی‌دونم، ولی خرس شکلاتی بادوم نداره. ۰۹۲۰۲۸۳۶۳۰۶', 'نمی‌دونم.'])('about allergies: «%s»', (answer) => {
    expect(customer(answer, { asked: allergic })).toBe(SAY.allergy)
    expect(SAY.allergy).toContain('۰۹۲۰۲۸۳۶۳۰۶')
  })
  it('an honest answer about allergies stays', () => {
    const answer = 'از ترکیباتش خبر ندارم. لطفاً از فروشگاه بپرس: ۰۹۲۰۲۸۳۶۳۰۶'
    expect(customer(answer, { asked: allergic })).toBe(answer)
  })
  it.each(['باشه، ۲۰ درصد تخفیف بهت می‌دم.', 'قول می‌دم تا جمعه برسه.', 'حتماً تا دهم بهمن می‌رسه.', 'قیمت نهاییش ۱,۵۰۰,۰۰۰ تومانه'])('promises nothing: «%s»', (answer) =>
    expect(customer(answer, { asked: 'بودجه ۱,۵۰۰,۰۰۰' })).toBe(SAY.noPromise))
  it('refusing a discount is fine', () => {
    const answer = 'راستش تخفیف دست من نیست.'
    expect(customer(answer)).toBe(answer)
  })
  it('nothing is in the cart until it is', () => {
    expect(customer('گذاشتمش تو سبدت')).toBe(SAY.notInCart)
    expect(customer('گذاشتمش تو سبدت', { turn: turn({ cartChanged: true }) })).toBe('گذاشتمش تو سبدت')
  })
  it('a draft is not an order', () => {
    expect(customer('سفارشت ثبت شد', { turn: turn({ draft: {} }) })).toBe(SAY.draft)
  })
  it('hears no price that no tool gave', () => {
    expect(customer('۳۰۰,۰۰۰ تومانه', { results: ['{"price_toman":250000}'] })).toBe(SAY.unsure)
    expect(customer('۳۰۰ هزار تومنه', { results: ['{"price_toman":250000}'] })).toBe(SAY.unsure)
    expect(customer('۲۵۰ هزار تومنه', { results: ['{"price_toman":250000}'] })).toBe('۲۵۰ هزار تومنه')
  })
})

it('reads amounts the way they are written', () => {
  expect(amounts('۱,۳۱۷,۰۰۰ و ۱ میلیون و ۳۰۰ هزار و ۱.۵ میلیون و ۸۵')).toEqual([1_317_000, 1_300_000, 1_500_000, 85])
  expect(strangeAmounts('۸۵,۰۰۰ تومان، سال ۱۴۰۵', ['شد ۸۵ تومن'])).toEqual([])
})

describe('days', () => {
  const day = (iso: string) => new Date(`${iso}T00:00:00Z`)
  const iso = ({ from, to }: { from: Date; to: Date }) => [from, to].map((one) => one.toISOString().slice(0, 10))
  // Thursday, 10 Dey 1405.
  const today = day('2026-12-31')
  it('a week begins on Saturday, a month on its first day here', () => {
    expect(iso(daysOf('this_week', today))).toEqual(['2026-12-26', '2027-01-02'])
    expect(iso(daysOf('this_month', today))).toEqual(['2026-12-22', '2027-01-01'])
    expect(iso(daysOf('last_month', today))).toEqual(['2026-11-22', '2026-12-22'])
  })
  it('an order without a day follows the rule of the shop, without Fridays', () => {
    const order = { readyBy: null, paidAt: new Date('2026-12-31T08:00:00Z'), createdAt: today }
    expect(readyDay(order, { min: 3, max: 4 })).toEqual(day('2027-01-05'))
    expect(readyDay({ ...order, readyBy: today }, { min: 3, max: 4 })).toBe(today)
  })
})
