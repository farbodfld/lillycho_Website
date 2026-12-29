import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { placeOrderAction, quoteAction } from '@/app/actions/checkout'
import { addToCartAction, getCartAction, setGiftNoteAction } from '@/app/actions/cart'
import { saveGiftCardAction, saveOrderDaysAction } from '@/app/actions/admin-store'
import { updateProductAction } from '@/app/actions/admin-products'
import { faq, orderPolicy } from '@/data/site'
import { db } from '@/lib/db'
import { waysToPay } from '@/lib/payment/methods'
import { BANK_CARD_KEY, getBankCard, getGiftCardPrice, getOrderDays, saveSetting } from '@/lib/settings'
import { mergeGuestCart } from '@/lib/shop/cart'
import { as, visitor, type Visitor } from './context'
import { checkoutForm, cleanUp, formOf, guestWithCart, makeProduct, makeUser, orderNumberIn } from './fixtures'

const KEYS = ['order.days', 'order.gift_card', BANK_CARD_KEY]
let before: { key: string; value: unknown }[]
beforeAll(async () => {
  before = await db.setting.findMany({ where: { key: { in: KEYS } } })
})
const putBack = async () => {
  await db.setting.deleteMany({ where: { key: { in: KEYS } } })
  await db.setting.createMany({ data: before as never })
}
afterEach(async () => {
  vi.unstubAllEnvs()
  await putBack()
})
afterAll(cleanUp)

const buy = async (who: Visitor, extra: Record<string, string> = {}) => {
  const form = await checkoutForm(extra)
  return as(who, () => placeOrderAction({} as never, form))
}
const orderOf = (redirect?: string) =>
  db.order.findUniqueOrThrow({ where: { orderNumber: orderNumberIn(redirect) }, include: { payments: true } })

describe('the gift card', () => {
  it('is free until the panel says otherwise, and is then part of the total', async () => {
    const { variantId } = await makeProduct({ price: 100_000 })
    const gift = { gift: 'on', giftNoteFa: 'تولدت مبارک' }

    const free = await orderOf((await buy(await guestWithCart(variantId), gift)).redirect)
    expect(free).toMatchObject({ giftNoteFa: 'تولدت مبارک', giftCardToman: 0, totalToman: 100_000 })

    const admin = await makeUser('admin')
    expect((await as(admin.visitor, () => saveGiftCardAction({}, formOf({ priceToman: '۲۰٬۰۰۰' })))).value).toEqual({ ok: 'ذخیره شد.' })
    const who = await guestWithCart(variantId)
    const quote = (await as(who, () => quoteAction({ gift: true }))).value
    expect(quote).toMatchObject({ ok: true, data: { giftCardToman: 20_000, totalToman: 120_000 } })
    const paid = await orderOf((await buy(who, gift)).redirect)
    expect(paid).toMatchObject({ giftCardToman: 20_000, totalToman: 120_000 })
    expect(paid.payments[0].amountToman).toBe(120_000)

    const none = await orderOf((await buy(await guestWithCart(variantId))).redirect)
    expect(none).toMatchObject({ giftNoteFa: null, giftCardToman: 0, totalToman: 100_000 })
  })

  it('is refused when it is ticked but empty, and never added to a course', async () => {
    const { variantId } = await makeProduct()
    const refused = await buy(await guestWithCart(variantId), { gift: 'on', giftNoteFa: ' ' })
    expect(refused.value?.fieldErrors?.giftNoteFa).toBeTruthy()

    const course = await makeProduct({ digital: true })
    const user = await makeUser()
    await as(user.visitor, () => addToCartAction({ variantId: course.variantId, quantity: 3 }))
    const order = await orderOf((await buy(user.visitor, { gift: 'on', giftNoteFa: 'سلام' })).redirect)
    expect(order).toMatchObject({ giftNoteFa: null, giftCardToman: 0, totalToman: 100_000 })
  })

  it('keeps its text with the cart, through signing in, until the order takes it', async () => {
    const { variantId } = await makeProduct()
    const guest = await guestWithCart(variantId)
    await as(guest, () => setGiftNoteAction('  برای مامان  '))
    expect((await as(guest, () => setGiftNoteAction('ا'.repeat(301)))).value).toMatchObject({ ok: false })

    const user = await makeUser()
    await mergeGuestCart(user.id, guest.cookies.get('lillycho.cart') as string)
    const cart = async () => (await as(user.visitor, getCartAction)).value
    expect(await cart()).toMatchObject({ ok: true, data: { giftNoteFa: 'برای مامان', count: 1 } })

    await buy(user.visitor, { gift: 'on', giftNoteFa: 'برای مامان' })
    expect(await cart()).toMatchObject({ ok: true, data: { giftNoteFa: '', count: 0 } })
  })
})

describe('checkout', () => {
  it('names everything that is missing at once', async () => {
    const { variantId } = await makeProduct()
    const { value } = await as(await guestWithCart(variantId), () =>
      placeOrderAction({} as never, formOf({ customerName: '', customerPhone: '12', province: 'ناکجا', city: '', line1: '' })),
    )
    expect(Object.keys(value?.fieldErrors ?? {}).sort()).toEqual([
      'city', 'customerName', 'customerPhone', 'line1', 'province', 'shippingMethodId',
    ])
    expect(Object.values(value?.fieldErrors ?? {}).every((text) => /[\u0600-\u06ff]/.test(text))).toBe(true)
  })

  it('offers a transfer beside the gateway only when there is a card, and honours the choice', async () => {
    expect(await waysToPay()).toEqual(['card'])
    vi.stubEnv('PAYMENT_DRIVER', 'mock')
    const bank = await getBankCard()
    await saveSetting(BANK_CARD_KEY, { ...bank, cardNumber: '' })
    expect(await waysToPay()).toEqual(['online'])

    // Asking for what is not on offer gets what is.
    const { variantId } = await makeProduct({ stock: 9 })
    const forced = await buy(await guestWithCart(variantId), { payBy: 'card' })
    expect(forced.redirect).toContain('/mock-gateway/')

    await saveSetting(BANK_CARD_KEY, { ...bank, cardNumber: '6037990000000000' })
    expect(await waysToPay()).toEqual(['online', 'card'])
    expect((await buy(await guestWithCart(variantId))).redirect).toContain('/mock-gateway/')
    const card = await orderOf((await buy(await guestWithCart(variantId), { payBy: 'card' })).redirect)
    expect(card.payments).toMatchObject([{ provider: 'CARD_TO_CARD', status: 'PENDING' }])
    // A transfer gets a day, not the gateway's half hour.
    expect(card.expiresAt!.getTime() - Date.now()).toBeGreaterThan(23 * 3_600_000)
  })
})

describe('what the panel decides', () => {
  it('takes the days from one place, and refuses impossible ones', async () => {
    const admin = await makeUser('admin')
    const save = (values: Record<string, string>) => as(admin.visitor, () => saveOrderDaysAction({}, formOf(values)))
    const days = { readyMin: '۲', readyMax: '3', customMin: '6', customMax: '8' }

    expect((await save({ ...days, readyMin: '9' })).value).toHaveProperty('error')
    expect((await save({ ...days, customMax: '' })).value).toHaveProperty('error')
    expect((await save(days)).value).toEqual({ ok: 'ذخیره شد.' })

    const saved = await getOrderDays()
    expect(saved).toEqual({ ready: { min: 2, max: 3 }, custom: { min: 6, max: 8 } })
    for (const text of [orderPolicy(saved)[0].bodyFa, faq(saved).find((item) => item.questionFa.includes('چند روزه'))!.answerFa]) {
      expect(text).toContain('۲ تا ۳ روز کاری')
      expect(text).toContain('۶ تا ۸ روز کاری')
    }
  })

  it('survives a damaged setting', async () => {
    await db.setting.deleteMany({ where: { key: { in: ['order.days', 'order.gift_card'] } } })
    await db.setting.createMany({ data: [{ key: 'order.days', value: 'x' }, { key: 'order.gift_card', value: { priceToman: -5 } }] })
    expect((await getOrderDays()).ready).toEqual({ min: 3, max: 4 })
    expect(await getGiftCardPrice()).toBe(0)
  })

  it('is closed to customers', async () => {
    const customer = await makeUser()
    for (const who of [customer.visitor, visitor()]) {
      expect((await as(who, () => saveGiftCardAction({}, formOf({ priceToman: '1' })))).value).toBeUndefined()
      expect((await as(who, () => saveOrderDaysAction({}, formOf({})))).value).toBeUndefined()
    }
  })

  it('keeps an empty product fact as unknown', async () => {
    const { productId } = await makeProduct()
    const admin = await makeUser('admin')
    await as(admin.visitor, () =>
      updateProductAction({}, formOf({ productId, nameFa: 'تست', descriptionHtml: '', pieceCount: '', accent: 'ruby', sizeFa: 'کوچک: ۱۰ گرم\r\nبزرگ: ۲۰ گرم', ingredientsFa: '  ', allergensFa: '', storageFa: '' })),
    )
    expect(await db.product.findUniqueOrThrow({ where: { id: productId } })).toMatchObject({
      sizeFa: 'کوچک: ۱۰ گرم\nبزرگ: ۲۰ گرم', ingredientsFa: null, allergensFa: null, storageFa: null,
    })
  })
})
