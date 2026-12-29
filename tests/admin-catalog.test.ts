import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  addVariantAction,
  createProductAction,
  deleteCategoryAction,
  deleteOptionGroupAction,
  deleteProductAction,
  deleteVariantAction,
  duplicateProductAction,
  moveProductAction,
  moveVariantAction,
  renameVariantAction,
  saveCategoryAction,
  saveOptionGroupAction,
  showProductAction,
} from '@/app/actions/admin-catalog'
import { updateVariantAction, type AdminActionState } from '@/app/actions/admin-products'
import { saveOwnerPhonesAction } from '@/app/actions/admin-store'
import { placeOrderAction } from '@/app/actions/checkout'
import { ordersWhere } from '@/lib/admin-orders'
import { getCategories, getProductBySlug, getProducts } from '@/lib/catalog'
import { db } from '@/lib/db'
import { pageOf } from '@/lib/paging'
import { getOwnerPhones } from '@/lib/settings'
import { as, visitor, type Visitor } from './context'
import { checkoutForm, cleanUp, formOf, guestWithCart, makeProduct, makeUser, orderNumberIn, stockOf } from './fixtures'

let admin: Visitor
let owner: Visitor
/** Rows made through the panel, which have no name of a test. */
const made: { products: string[]; categories: string[] } = { products: [], categories: [] }
const mark = `آزمون ${Math.random().toString(36).slice(2, 8)}`

beforeAll(async () => {
  admin = (await makeUser('admin')).visitor
  owner = (await makeUser('owner')).visitor
})
afterAll(async () => {
  // Before the categories, which may still have these products in them.
  await cleanUp()
  await db.product.deleteMany({ where: { OR: [{ slug: { in: made.products } }, { nameFa: { contains: mark } }] } })
  await db.category.deleteMany({ where: { OR: [{ id: { in: made.categories } }, { nameFa: { contains: mark } }] } })
  await db.$disconnect()
})

type Action = (state: AdminActionState, form: FormData) => Promise<AdminActionState>
const act = (action: Action, values: Record<string, string>, who = admin) => as(who, () => action({}, formOf(values)))
const order = async (variantId: string) => {
  const placed = await as(await guestWithCart(variantId), async () => placeOrderAction(null, await checkoutForm()))
  const number = orderNumberIn(placed.redirect)
  expect(number).toBeTruthy()
  return number!
}

describe('making a product', () => {
  it('starts hidden, last in its category, and shows once it is switched on', async () => {
    const category = await db.category.findUniqueOrThrow({ where: { slug: 'chocolates' } })
    const slug = `t-new-${Date.now().toString(36)}`
    made.products.push(slug)
    const values = { nameFa: `شکلات ${mark}`, categoryId: category.id, priceToman: '۱۲۰۰۰۰', stock: '۳', slug }
    expect((await act(createProductAction, values)).redirect).toBe(`/admin/products/${slug}`)
    const product = await db.product.findUniqueOrThrow({ where: { slug }, include: { variants: true } })
    expect(product).toMatchObject({ isActive: false, variants: [{ priceToman: 120_000, stock: 3 }] })
    expect(await getProductBySlug(slug)).toBeFalsy()
    await act(showProductAction, { id: product.id, show: 'yes' })
    expect(await getProductBySlug(slug)).toBeTruthy()
    // The same address twice is refused.
    expect((await act(createProductAction, values)).value?.error).toBeTruthy()
  })

  it('refuses a free product and a visitor', async () => {
    const { categoryId } = await db.product.findFirstOrThrow({ select: { categoryId: true } })
    const values = { nameFa: mark, categoryId, priceToman: '0', stock: '1', slug: '' }
    expect((await act(createProductAction, values)).value?.error).toBeTruthy()
    const stranger = await act(createProductAction, { ...values, priceToman: '1000' }, visitor())
    expect(stranger.redirect).toContain('/admin/login')
    const customer = await act(createProductAction, { ...values, priceToman: '1000' }, (await makeUser('user')).visitor)
    expect(customer.redirect ?? customer.threw).toBeTruthy()
    expect(await db.product.count({ where: { nameFa: mark } })).toBe(0)
  })

  it('copies everything but the stock, hidden', async () => {
    const source = await db.product.findUniqueOrThrow({
      where: { slug: 'chocolate-bear' },
      include: { variants: true, images: true, optionGroups: { include: { values: true } } },
    })
    const slug = (await act(duplicateProductAction, { id: source.id })).redirect!.split('/').at(-1)!
    made.products.push(slug)
    const copy = await db.product.findUniqueOrThrow({
      where: { slug },
      include: { variants: true, images: true, optionGroups: { include: { values: true } } },
    })
    expect(copy).toMatchObject({ isActive: false, sizeFa: source.sizeFa, sourceSlug: null, bestSellerRank: null })
    expect(copy.variants).toHaveLength(source.variants.length)
    expect(copy.images).toHaveLength(source.images.length)
    expect(copy.optionGroups.flatMap((group) => group.values)).toHaveLength(source.optionGroups.flatMap((group) => group.values).length)
    expect(copy.variants.every((variant) => variant.stock === 0)).toBe(true)
  })
})

describe('what was ordered stays', () => {
  it('hides an ordered product and deletes one nobody ordered', async () => {
    const [ordered, never] = await Promise.all([makeProduct(), makeProduct()])
    const number = await order(ordered.variantId)
    expect((await act(deleteProductAction, { id: ordered.productId })).value?.ok).toContain('پنهان')
    expect(await db.product.findUnique({ where: { id: ordered.productId } })).toMatchObject({ isActive: false })
    const item = await db.orderItem.findFirstOrThrow({ where: { order: { orderNumber: number } } })
    expect(item.variantId).toBe(ordered.variantId)

    expect((await act(deleteProductAction, { id: never.productId })).redirect).toBe('/admin/products')
    expect(await db.product.findUnique({ where: { id: never.productId } })).toBeNull()
  })

  it('does the same for a variant, and keeps the last one', async () => {
    const { productId, variantId } = await makeProduct({ variants: 3 })
    await order(variantId)
    const others = await db.productVariant.findMany({ where: { productId, id: { not: variantId } } })
    expect((await act(deleteVariantAction, { id: variantId })).value?.ok).toContain('پنهان')
    expect(await db.productVariant.findUnique({ where: { id: variantId } })).toMatchObject({ isActive: false })
    await act(deleteVariantAction, { id: others[0].id })
    expect(await db.productVariant.findUnique({ where: { id: others[0].id } })).toBeNull()

    const single = await makeProduct()
    expect((await act(deleteVariantAction, { id: single.variantId })).value?.error).toBeTruthy()
  })

  it('does the same for a category', async () => {
    await act(saveCategoryAction, { id: '', nameFa: `دسته ${mark}`, leadFa: '', slug: '', isActive: 'on' })
    const category = await db.category.findFirstOrThrow({ where: { nameFa: `دسته ${mark}` } })
    made.categories.push(category.id)
    const { productId, variantId, slug } = await makeProduct()
    await db.product.update({ where: { id: productId }, data: { categoryId: category.id } })

    expect((await getCategories()).some((row) => row.slug === category.slug)).toBe(true)
    expect((await act(deleteCategoryAction, { id: category.id })).value?.error).toBeTruthy()
    await order(variantId)
    expect((await act(deleteCategoryAction, { id: category.id })).value?.ok).toContain('پنهان')

    // Hidden: gone from the menu and the list, and what is in a cart cannot be ordered.
    expect((await getCategories()).some((row) => row.slug === category.slug)).toBe(false)
    expect((await getProducts()).some((row) => row.slug === slug)).toBe(false)
    const refused = await as(await guestWithCart(variantId), async () => placeOrderAction(null, await checkoutForm()))
    expect(orderNumberIn(refused.redirect)).toBeUndefined()

    await db.product.update({ where: { id: productId }, data: { category: { connect: { slug: 'chocolates' } } } })
    await act(deleteCategoryAction, { id: category.id })
    expect(await db.category.findUnique({ where: { id: category.id } })).toBeNull()
  })
})

describe('sorting', () => {
  it('moves a product and keeps every other one in its place', async () => {
    const list = async () =>
      (await db.product.findMany({
        where: { category: { slug: 'crystals' } }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], select: { id: true, sortOrder: true },
      }))
    const before = await list()
    const third = before[2].id
    await act(moveProductAction, { id: third, move: 'first' })
    expect((await list()).map((row) => row.id)).toEqual([third, ...before.map((row) => row.id).filter((id) => id !== third)])
    await act(moveProductAction, { id: third, move: 'down' })
    await act(moveProductAction, { id: third, move: 'down' })
    expect((await list()).map((row) => row.id)).toEqual(before.map((row) => row.id))
  })
})

describe('variants and their options', () => {
  it('adds, renames, moves and refuses twins, and the choices follow', async () => {
    const { productId, variantId } = await makeProduct()
    const add = (value: string) => act(addVariantAction, { productId, priceToman: '1000', stock: '1', 'option:سایز': value })
    expect((await add('بزرگ')).value?.error).toBeTruthy()

    await act(saveOptionGroupAction, { productId, groupId: '', label: 'سایز', value: 'کوچک' })
    expect((await add('بزرگ')).value?.ok).toBeTruthy()
    expect((await add('بزرگ')).value?.error).toBeTruthy()
    const values = async () =>
      (await db.productOptionValue.findMany({ where: { group: { productId } }, orderBy: { sortOrder: 'asc' } })).map((row) => row.value)
    expect(await values()).toEqual(['کوچک', 'بزرگ'])

    const big = await db.productVariant.findFirstOrThrow({ where: { productId, id: { not: variantId } } })
    await act(renameVariantAction, { id: big.id, 'option:سایز': 'خیلی بزرگ' })
    await act(moveVariantAction, { id: big.id, move: 'first' })
    expect(await values()).toEqual(['خیلی بزرگ', 'کوچک'])

    // Without the option the two would be the same thing to a buyer.
    const group = await db.productOptionGroup.findFirstOrThrow({ where: { productId } })
    expect((await act(deleteOptionGroupAction, { productId, groupId: group.id })).value?.error).toBeTruthy()
    await act(deleteVariantAction, { id: big.id })
    expect((await act(deleteOptionGroupAction, { productId, groupId: group.id })).value?.ok).toBeTruthy()
    expect(await db.productVariant.findUnique({ where: { id: variantId } })).toMatchObject({ options: {} })
  })
})

describe('saving a price while somebody buys', () => {
  it('does not put the sold one back', async () => {
    const { variantId } = await makeProduct({ stock: 5 })
    await order(variantId)
    const form = { variantId, priceToman: '150000', stock: '5', stockBefore: '5', isActive: 'on' }
    expect((await act(updateVariantAction, form)).value?.ok).toBeTruthy()
    expect(await stockOf(variantId)).toBe(4)
    // A form that does not say what it showed is refused, not half saved.
    const { stockBefore: _shown, ...partial } = form
    expect((await act(updateVariantAction, { ...partial, stock: '9' })).value?.error).toBeTruthy()
    // A stock counted before the sale is refused, not written over it.
    expect((await act(updateVariantAction, { ...form, stock: '9' })).value?.error).toBeTruthy()
    expect(await stockOf(variantId)).toBe(4)
    await act(updateVariantAction, { ...form, stock: '9', stockBefore: '4' })
    expect(await stockOf(variantId)).toBe(9)
  })
})

describe('the order list', () => {
  it('finds an order by number, name and phone in any spelling', async () => {
    const { variantId } = await makeProduct()
    const number = await order(variantId)
    const row = await db.order.findUniqueOrThrow({ where: { orderNumber: number } })
    const finds = async (q: string) => (await db.order.count({ where: { AND: [ordersWhere({ q }), { id: row.id }] } })) === 1
    const phone = row.customerPhone
    const persian = phone.replace(/\d/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)])
    for (const q of [number, number.toLowerCase(), 'خریدار', phone, persian, `+98${phone.slice(1)}`, `${phone.slice(0, 4)} ${phone.slice(4)}`]) {
      expect(await finds(q), q).toBe(true)
    }
    expect(await finds('LC-000000')).toBe(false)
    expect(await db.order.count({ where: { AND: [ordersWhere({ status: 'PAID' }), { id: row.id }] } })).toBe(0)
    expect(await db.order.count({ where: { AND: [ordersWhere({ days: '1' }), { id: row.id }] } })).toBe(1)
    expect(ordersWhere({ status: "'; drop", days: '9999' })).toEqual({})
  })

  it('keeps the page inside the list', () => {
    expect(pageOf('3', 45)).toMatchObject({ page: 3, pages: 3, skip: 40 })
    expect(pageOf('99', 45).page).toBe(3)
    expect(pageOf('-1', 45).page).toBe(1)
    expect(pageOf('x', 0)).toMatchObject({ page: 1, pages: 1, skip: 0 })
  })
})

describe('the owner’s phone numbers', () => {
  it('are written only by the owner', async () => {
    const before = await getOwnerPhones()
    const mine = await act(saveOwnerPhonesAction, { phones: '۰۹۰۰۰۰۰۰۰۰۱\n09000000002\n09000000001' }, owner)
    expect(mine.value?.ok).toBeTruthy()
    expect(await getOwnerPhones()).toEqual(['09000000001', '09000000002'])
    expect((await act(saveOwnerPhonesAction, { phones: '021' }, owner)).value?.error).toBeTruthy()
    const other = await act(saveOwnerPhonesAction, { phones: '09000000003' })
    expect(other.value?.ok).toBeUndefined()
    expect(await getOwnerPhones()).toEqual(['09000000001', '09000000002'])
    await act(saveOwnerPhonesAction, { phones: before.join('\n') }, owner)
  })
})
