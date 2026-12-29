'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import type { Prisma } from '@prisma/client'
import type { AdminActionState } from '@/app/actions/admin-products'
import {
  hasTwins,
  lockList,
  newSlug,
  optionsOf,
  saveOrder,
  syncOptionValues,
  TX,
  wasOrdered,
} from '@/lib/admin-catalog'
import { audit } from '@/lib/audit'
import { requireAdmin } from '@/lib/auth/dal'
import { db } from '@/lib/db'
import { MOVES } from '@/lib/reorder'
import { revalidateEverything, revalidateStorefront } from '@/lib/revalidate'
import { optionText, price, stockCount, textField } from '@/lib/validation'

/**
 * Making, copying, ordering and removing products, their variants and photos,
 * and categories.
 *
 * Nothing that appears in an order is ever deleted. It is hidden, so the order
 * and its reports keep pointing at something.
 */

class Refused extends Error {}

/** Runs a transaction; a `Refused` becomes the message the admin sees. */
async function attempt<T>(task: (tx: Prisma.TransactionClient) => Promise<T>): Promise<{ value: T } | { error: string }> {
  try {
    return { value: await db.$transaction(task, TX) }
  } catch (cause) {
    if (cause instanceof Refused) return { error: cause.message }
    throw cause
  }
}

const GONE = 'پیدا نشد. صفحه رو تازه کن.'
const firstIssue = (error: z.ZodError) => error.issues[0]?.message ?? 'ورودی نامعتبره.'

const slugField = z
  .string()
  .trim()
  .toLowerCase()
  .max(60, 'آدرس بلنده.')
  .regex(/^([a-z0-9]+(-[a-z0-9]+)*)?$/, 'آدرس فقط حروف انگلیسی، عدد و خط تیره.')

const Moving = z.object({ id: z.string().min(1), move: z.enum(MOVES) })
const readMove = (formData: FormData) =>
  Moving.safeParse({ id: textField(formData, 'id'), move: formData.get('move') })

async function refreshProduct(slug: string, alsoIn: string[] = []) {
  await revalidateStorefront([slug], alsoIn)
  revalidatePath('/admin/products')
}

const nextPlace = (last: { sortOrder: number } | null) => (last?.sortOrder ?? -1) + 1

// --- Products ---------------------------------------------------------------

const NewProduct = z.object({
  nameFa: z.string().trim().min(1, 'اسم محصول لازمه.').max(120, 'اسم محصول بلنده.'),
  categoryId: z.string().min(1, 'دسته رو انتخاب کن.'),
  priceToman: price,
  stock: stockCount,
  slug: slugField,
  isDigital: z.boolean(),
})

/** A new product starts hidden, so nobody sees it before it has photos and a text. */
export async function createProductAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const admin = await requireAdmin()
  const parsed = NewProduct.safeParse({
    nameFa: textField(formData, 'nameFa'),
    categoryId: textField(formData, 'categoryId'),
    priceToman: textField(formData, 'priceToman'),
    stock: textField(formData, 'stock'),
    slug: textField(formData, 'slug'),
    isDigital: formData.get('isDigital') === 'on',
  })
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { priceToman, stock, categoryId, ...data } = parsed.data
  const slug = data.slug || newSlug('p')

  const made = await attempt(async (tx) => {
    await lockList(tx, `products:${categoryId}`)
    if (!(await tx.category.findUnique({ where: { id: categoryId }, select: { id: true } }))) throw new Refused('این دسته پیدا نشد.')
    if (await tx.product.findUnique({ where: { slug }, select: { id: true } })) throw new Refused('این آدرس قبلاً گرفته شده.')
    const last = await tx.product.findFirst({ where: { categoryId }, orderBy: { sortOrder: 'desc' }, select: { sortOrder: true } })
    const product = await tx.product.create({
      data: {
        ...data,
        slug,
        categoryId,
        isActive: false,
        sortOrder: nextPlace(last),
        variants: { create: { priceToman, stock, isDefault: true } },
      },
    })
    await audit(admin, 'product.create', product.id, { product: slug, nameFa: product.nameFa }, tx)
  })
  if ('error' in made) return made
  revalidatePath('/admin/products')
  redirect(`/admin/products/${slug}`)
}

/** A hidden copy with everything but the stock, which nobody has counted yet. */
export async function duplicateProductAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const admin = await requireAdmin()
  const slug = newSlug('p')

  const made = await attempt(async (tx) => {
    const source = await tx.product.findUnique({
      where: { id: textField(formData, 'id') },
      include: { variants: true, images: true, optionGroups: { include: { values: true } } },
    })
    if (!source) throw new Refused(GONE)
    await lockList(tx, `products:${source.categoryId}`)
    const last = await tx.product.findFirst({
      where: { categoryId: source.categoryId },
      orderBy: { sortOrder: 'desc' },
      select: { sortOrder: true },
    })
    const copy = await tx.product.create({
      data: {
        slug,
        nameFa: `${source.nameFa} (کپی)`,
        descriptionFa: source.descriptionFa,
        descriptionHtml: source.descriptionHtml,
        accent: source.accent,
        rainbow: source.rainbow,
        pieceCount: source.pieceCount,
        minQuantity: source.minQuantity,
        isDigital: source.isDigital,
        isActive: false,
        sortOrder: nextPlace(last),
        sizeFa: source.sizeFa,
        occasionsFa: source.occasionsFa,
        tasteFa: source.tasteFa,
        typeFa: source.typeFa,
        weightGrams: source.weightGrams,
        ingredientsFa: source.ingredientsFa,
        allergensFa: source.allergensFa,
        storageFa: source.storageFa,
        categoryId: source.categoryId,
        images: {
          create: source.images.map(({ url, tileUrl, useOriginal, alt, sortOrder }) => ({ url, tileUrl, useOriginal, alt, sortOrder })),
        },
        variants: {
          create: source.variants.map((variant) => ({
            options: optionsOf(variant),
            priceToman: variant.priceToman,
            stock: 0,
            isActive: variant.isActive,
            isDefault: variant.isDefault,
            sortOrder: variant.sortOrder,
          })),
        },
        optionGroups: {
          create: source.optionGroups.map(({ label, sortOrder, values }) => ({
            label,
            sortOrder,
            values: { create: values.map((row) => ({ value: row.value, sortOrder: row.sortOrder })) },
          })),
        },
      },
    })
    await audit(admin, 'product.create', copy.id, { product: slug, copyOf: source.slug }, tx)
  })
  if ('error' in made) return made
  revalidatePath('/admin/products')
  redirect(`/admin/products/${slug}`)
}

export async function moveProductAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const admin = await requireAdmin()
  const parsed = readMove(formData)
  if (!parsed.success) return { error: 'ورودی نامعتبره.' }
  const { id, move } = parsed.data

  const done = await attempt(async (tx) => {
    const product = await tx.product.findUnique({ where: { id }, select: { slug: true, categoryId: true } })
    if (!product) throw new Refused(GONE)
    await lockList(tx, `products:${product.categoryId}`)
    const rows = await tx.product.findMany({
      where: { categoryId: product.categoryId },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      select: { id: true, sortOrder: true },
    })
    await saveOrder(rows, id, move, (row, sortOrder) => tx.product.update({ where: { id: row }, data: { sortOrder } }))
    await audit(admin, 'product.move', id, { product: product.slug, move }, tx)
    return product.slug
  })
  if ('error' in done) return done
  await refreshProduct(done.value)
  return { ok: 'جابه‌جا شد.' }
}

/** Shows or hides a product from the list, without opening it. */
export async function showProductAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const admin = await requireAdmin()
  const id = textField(formData, 'id')
  const isActive = formData.get('show') === 'yes'
  const { count } = await db.product.updateMany({ where: { id }, data: { isActive } })
  if (!count) return { error: GONE }
  const product = await db.product.findUniqueOrThrow({ where: { id }, select: { slug: true } })
  await audit(admin, 'product.update', id, { product: product.slug, isActive })
  await refreshProduct(product.slug)
  return { ok: isActive ? 'توی فروشگاه دیده می‌شه.' : 'پنهان شد.' }
}

/** Deletes a product that was never ordered, and hides one that was. */
export async function deleteProductAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const admin = await requireAdmin()
  const id = textField(formData, 'id')

  const done = await attempt(async (tx) => {
    const product = await tx.product.findUnique({
      where: { id },
      include: { category: { select: { slug: true } }, occasions: { select: { nameFa: true } } },
    })
    if (!product) throw new Refused(GONE)
    // An order takes its stock from these rows. Holding them means one that is
    // being placed right now is finished before the orders are counted.
    await tx.productVariant.updateMany({ where: { productId: id }, data: { stock: { increment: 0 } } })

    if (await wasOrdered(tx, product)) {
      await tx.product.update({ where: { id }, data: { isActive: false } })
      await audit(admin, 'product.update', id, { product: product.slug, isActive: false }, tx)
      return { product, deleted: false }
    }
    if (product.occasions.length) {
      throw new Refused(`این محصول هدیه‌ی «${product.occasions[0].nameFa}» توی صفحه‌ی اصلیه. اول اونجا یه هدیه‌ی دیگه بذار.`)
    }
    await tx.product.delete({ where: { id } })
    await audit(admin, 'product.delete', id, { product: product.slug, nameFa: product.nameFa }, tx)
    return { product, deleted: true }
  })
  if ('error' in done) return done
  const { product, deleted } = done.value
  await refreshProduct(product.slug, [product.category.slug])
  if (deleted) redirect('/admin/products')
  return { ok: 'این محصول توی سفارش‌ها هست، پس حذف نشد و فقط پنهان شد.' }
}

// --- Variants ---------------------------------------------------------------

const OPTION = 'option:'

/** The values typed for a variant, one for every option the product has. */
function readOptions(formData: FormData, labels: string[]) {
  const options: Record<string, string> = {}
  for (const label of labels) {
    const parsed = optionText.safeParse(textField(formData, OPTION + label))
    if (!parsed.success) throw new Refused(`«${label}» رو برای این مدل بنویس.`)
    options[label] = parsed.data
  }
  return options
}

const readProduct = (tx: Prisma.TransactionClient, id: string) =>
  tx.product.findUnique({
    where: { id },
    include: {
      optionGroups: { orderBy: { sortOrder: 'asc' } },
      variants: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
    },
  })

export async function addVariantAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const admin = await requireAdmin()
  const parsed = z
    .object({ productId: z.string().min(1), priceToman: price, stock: stockCount })
    .safeParse(Object.fromEntries(['productId', 'priceToman', 'stock'].map((name) => [name, textField(formData, name)])))
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { productId, priceToman, stock } = parsed.data

  const done = await attempt(async (tx) => {
    await lockList(tx, `variants:${productId}`)
    const product = await readProduct(tx, productId)
    if (!product) throw new Refused(GONE)
    const labels = product.optionGroups.map((group) => group.label)
    if (!labels.length && product.variants.length) {
      throw new Refused('اول یه انتخاب مثل «سایز» اضافه کن تا مدل‌ها از هم جدا بشن.')
    }
    const options = readOptions(formData, labels)
    if (hasTwins([...product.variants.map(optionsOf), options], labels)) throw new Refused('این مدل از قبل هست.')
    const variant = await tx.productVariant.create({
      data: { productId, options, priceToman, stock, sortOrder: nextPlace(product.variants.at(-1) ?? null), isDefault: !product.variants.length },
    })
    await syncOptionValues(tx, productId)
    await audit(admin, 'variant.create', variant.id, { product: product.slug, options, priceToman, stock }, tx)
    return product.slug
  })
  if ('error' in done) return done
  await refreshProduct(done.value)
  return { ok: 'مدل اضافه شد.' }
}

/** Corrects what a variant is called, for example «کوچک» to «۲۵۰ گرمی». */
export async function renameVariantAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const admin = await requireAdmin()
  const id = textField(formData, 'id')

  const done = await attempt(async (tx) => {
    const owner = await tx.productVariant.findUnique({ where: { id }, select: { productId: true } })
    if (!owner) throw new Refused(GONE)
    await lockList(tx, `variants:${owner.productId}`)
    const product = (await readProduct(tx, owner.productId))!
    const labels = product.optionGroups.map((group) => group.label)
    const options = readOptions(formData, labels)
    const others = product.variants.filter((variant) => variant.id !== id).map(optionsOf)
    if (hasTwins([...others, options], labels)) throw new Refused('این مدل از قبل هست.')
    await tx.productVariant.update({ where: { id }, data: { options } })
    await syncOptionValues(tx, product.id)
    await audit(admin, 'variant.update', id, { product: product.slug, options }, tx)
    return product.slug
  })
  if ('error' in done) return done
  await refreshProduct(done.value)
  return { ok: 'ذخیره شد.' }
}

export async function moveVariantAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const admin = await requireAdmin()
  const parsed = readMove(formData)
  if (!parsed.success) return { error: 'ورودی نامعتبره.' }
  const { id, move } = parsed.data

  const done = await attempt(async (tx) => {
    const owner = await tx.productVariant.findUnique({ where: { id }, select: { productId: true } })
    if (!owner) throw new Refused(GONE)
    await lockList(tx, `variants:${owner.productId}`)
    const product = (await readProduct(tx, owner.productId))!
    await saveOrder(product.variants, id, move, (row, sortOrder) =>
      tx.productVariant.update({ where: { id: row }, data: { sortOrder } }),
    )
    await syncOptionValues(tx, product.id)
    await audit(admin, 'variant.move', id, { product: product.slug, move }, tx)
    return product.slug
  })
  if ('error' in done) return done
  await refreshProduct(done.value)
  return { ok: 'جابه‌جا شد.' }
}

/** Deletes a variant nobody ever ordered, and hides one that was. */
export async function deleteVariantAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const admin = await requireAdmin()
  const id = textField(formData, 'id')

  const done = await attempt(async (tx) => {
    const owner = await tx.productVariant.findUnique({ where: { id }, select: { productId: true } })
    if (!owner) throw new Refused(GONE)
    await lockList(tx, `variants:${owner.productId}`)
    const product = (await readProduct(tx, owner.productId))!
    if (product.variants.length < 2) throw new Refused('محصول باید حداقل یه مدل داشته باشه. خود محصول رو پنهان کن.')
    // Hidden first: that holds the row, so an order being placed is counted.
    await tx.productVariant.update({ where: { id }, data: { isActive: false } })
    const ordered = (await tx.orderItem.count({ where: { variantId: id } })) > 0
    if (!ordered) {
      await tx.productVariant.delete({ where: { id } })
      await syncOptionValues(tx, product.id)
    }
    await audit(admin, ordered ? 'variant.update' : 'variant.delete', id, { product: product.slug, isActive: false }, tx)
    return { slug: product.slug, ordered }
  })
  if ('error' in done) return done
  await refreshProduct(done.value.slug)
  return { ok: done.value.ordered ? 'این مدل توی سفارش‌ها هست، پس حذف نشد و فقط پنهان شد.' : 'مدل حذف شد.' }
}

const Group = z.object({
  productId: z.string().min(1),
  /** Empty for a new one. */
  groupId: z.string(),
  label: z.string().trim().min(1, 'اسم انتخاب لازمه، مثلاً «سایز».').max(30, 'اسم انتخاب بلنده.'),
})

/** Adds an option such as «سایز», or gives it another name. */
export async function saveOptionGroupAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const admin = await requireAdmin()
  const parsed = Group.safeParse(Object.fromEntries(['productId', 'groupId', 'label'].map((name) => [name, textField(formData, name)])))
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { productId, groupId, label } = parsed.data

  const done = await attempt(async (tx) => {
    await lockList(tx, `variants:${productId}`)
    const product = await readProduct(tx, productId)
    const old = product?.optionGroups.find((group) => group.id === groupId)
    if (!product || (groupId && !old)) throw new Refused(GONE)
    if (product.optionGroups.some((group) => group.label === label && group.id !== groupId)) {
      throw new Refused('این انتخاب از قبل هست.')
    }
    // Variants that exist already need a value for a new option too.
    const first = old ? null : optionText.safeParse(textField(formData, 'value'))
    if (first && !first.success) throw new Refused('بنویس مدل‌های فعلی کدومن، مثلاً «کوچک».')

    if (old) await tx.productOptionGroup.update({ where: { id: old.id }, data: { label } })
    else await tx.productOptionGroup.create({ data: { productId, label, sortOrder: nextPlace(product.optionGroups.at(-1) ?? null) } })
    for (const variant of product.variants) {
      const { [old?.label ?? label]: current, ...rest } = optionsOf(variant)
      await tx.productVariant.update({
        where: { id: variant.id },
        data: { options: { ...rest, [label]: first?.data ?? current ?? '' } },
      })
    }
    await syncOptionValues(tx, productId)
    await audit(admin, 'product.update', productId, { product: product.slug, option: label, ...(old ? { was: old.label } : {}) }, tx)
    return product.slug
  })
  if ('error' in done) return done
  await refreshProduct(done.value)
  return { ok: 'ذخیره شد.' }
}

export async function deleteOptionGroupAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const admin = await requireAdmin()
  const productId = textField(formData, 'productId')
  const groupId = textField(formData, 'groupId')

  const done = await attempt(async (tx) => {
    await lockList(tx, `variants:${productId}`)
    const product = await readProduct(tx, productId)
    const group = product?.optionGroups.find((row) => row.id === groupId)
    if (!product || !group) throw new Refused(GONE)
    const labels = product.optionGroups.map((row) => row.label).filter((label) => label !== group.label)
    if (hasTwins(product.variants.map(optionsOf), labels)) {
      throw new Refused(`بدون «${group.label}» بعضی مدل‌ها یکی می‌شن. اول مدل‌های اضافه رو حذف کن.`)
    }
    for (const variant of product.variants) {
      const rest = { ...optionsOf(variant) }
      delete rest[group.label]
      await tx.productVariant.update({ where: { id: variant.id }, data: { options: rest } })
    }
    await tx.productOptionGroup.delete({ where: { id: groupId } })
    await audit(admin, 'product.update', productId, { product: product.slug, optionRemoved: group.label }, tx)
    return product.slug
  })
  if ('error' in done) return done
  await refreshProduct(done.value)
  return { ok: 'حذف شد.' }
}

// --- Photos -----------------------------------------------------------------

export async function movePhotoAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const admin = await requireAdmin()
  const parsed = readMove(formData)
  if (!parsed.success) return { error: 'ورودی نامعتبره.' }
  const { id, move } = parsed.data

  const done = await attempt(async (tx) => {
    const image = await tx.productImage.findUnique({ where: { id }, include: { product: { select: { slug: true } } } })
    if (!image) throw new Refused(GONE)
    await lockList(tx, `photos:${image.productId}`)
    const rows = await tx.productImage.findMany({
      where: { productId: image.productId },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      select: { id: true, sortOrder: true },
    })
    await saveOrder(rows, id, move, (row, sortOrder) => tx.productImage.update({ where: { id: row }, data: { sortOrder } }))
    await audit(admin, 'product.image.update', image.productId, { product: image.product.slug, move }, tx)
    return image.product.slug
  })
  if ('error' in done) return done
  await refreshProduct(done.value)
  return { ok: 'جابه‌جا شد.' }
}

// --- Categories -------------------------------------------------------------

const CategoryInput = z.object({
  /** Empty for a new one. */
  id: z.string(),
  nameFa: z.string().trim().min(1, 'اسم دسته لازمه.').max(40, 'اسم دسته بلنده.'),
  leadFa: z.string().trim().max(200, 'توضیح باید کوتاه باشه.'),
  slug: slugField,
  isActive: z.boolean(),
})

function refreshCategories() {
  revalidateEverything()
  revalidatePath('/admin/categories')
}

export async function saveCategoryAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const admin = await requireAdmin()
  const parsed = CategoryInput.safeParse({
    id: textField(formData, 'id'),
    nameFa: textField(formData, 'nameFa'),
    leadFa: textField(formData, 'leadFa'),
    slug: textField(formData, 'slug'),
    isActive: formData.get('isActive') === 'on',
  })
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { id, slug: typed, ...data } = parsed.data

  const done = await attempt(async (tx) => {
    await lockList(tx, 'categories')
    if (await tx.category.findFirst({ where: { nameFa: data.nameFa, id: { not: id } }, select: { id: true } })) {
      throw new Refused('دسته‌ای با این اسم هست.')
    }
    if (id) {
      // The address stays: links to it are already out there.
      const { count } = await tx.category.updateMany({ where: { id }, data })
      if (!count) throw new Refused(GONE)
      await audit(admin, 'category.save', id, data, tx)
      return
    }
    const slug = typed || newSlug('c')
    if (await tx.category.findUnique({ where: { slug }, select: { id: true } })) throw new Refused('این آدرس قبلاً گرفته شده.')
    const last = await tx.category.findFirst({ orderBy: { sortOrder: 'desc' }, select: { sortOrder: true } })
    const category = await tx.category.create({ data: { ...data, slug, sortOrder: nextPlace(last) } })
    await audit(admin, 'category.save', category.id, { ...data, slug }, tx)
  })
  if ('error' in done) return done
  refreshCategories()
  return { ok: id ? 'ذخیره شد.' : 'دسته ساخته شد. وقتی یه محصول توش باشه توی منو میاد.' }
}

/** A hidden, empty copy: a product is only ever in one category. */
export async function duplicateCategoryAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const admin = await requireAdmin()
  const done = await attempt(async (tx) => {
    await lockList(tx, 'categories')
    const source = await tx.category.findUnique({ where: { id: textField(formData, 'id') } })
    if (!source) throw new Refused(GONE)
    const nameFa = `${source.nameFa} (کپی)`
    if (await tx.category.findFirst({ where: { nameFa }, select: { id: true } })) throw new Refused('از این دسته قبلاً کپی گرفتی. اول اسمش رو عوض کن.')
    const last = await tx.category.findFirst({ orderBy: { sortOrder: 'desc' }, select: { sortOrder: true } })
    const copy = await tx.category.create({
      data: { slug: newSlug('c'), nameFa, leadFa: source.leadFa, isActive: false, sortOrder: nextPlace(last) },
    })
    await audit(admin, 'category.save', copy.id, { nameFa, copyOf: source.slug }, tx)
  })
  if ('error' in done) return done
  refreshCategories()
  return { ok: 'کپی شد. تا وقتی نمایشش رو روشن نکنی پنهانه.' }
}

export async function moveCategoryAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const admin = await requireAdmin()
  const parsed = readMove(formData)
  if (!parsed.success) return { error: 'ورودی نامعتبره.' }
  const { id, move } = parsed.data
  const done = await attempt(async (tx) => {
    await lockList(tx, 'categories')
    const rows = await tx.category.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], select: { id: true, sortOrder: true } })
    const found = await saveOrder(rows, id, move, (row, sortOrder) => tx.category.update({ where: { id: row }, data: { sortOrder } }))
    if (!found) throw new Refused(GONE)
    await audit(admin, 'category.move', id, { move }, tx)
  })
  if ('error' in done) return done
  refreshCategories()
  return { ok: 'جابه‌جا شد.' }
}

/** Deletes an empty category. One with ordered products in it is hidden. */
export async function deleteCategoryAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const admin = await requireAdmin()
  const id = textField(formData, 'id')
  const done = await attempt(async (tx) => {
    await lockList(tx, `products:${id}`)
    const category = await tx.category.findUnique({ where: { id }, include: { products: { select: { id: true, slug: true } } } })
    if (!category) throw new Refused(GONE)
    for (const product of category.products) {
      if (!(await wasOrdered(tx, product))) continue
      await tx.category.update({ where: { id }, data: { isActive: false } })
      await audit(admin, 'category.save', id, { category: category.slug, isActive: false }, tx)
      return false
    }
    if (category.products.length) throw new Refused('این دسته هنوز محصول داره. اول محصول‌هاش رو ببر توی یه دسته‌ی دیگه.')
    await tx.category.delete({ where: { id } })
    await audit(admin, 'category.delete', id, { category: category.slug, nameFa: category.nameFa }, tx)
    return true
  })
  if ('error' in done) return done
  refreshCategories()
  return { ok: done.value ? 'دسته حذف شد.' : 'محصول‌های این دسته توی سفارش‌ها هستن، پس حذف نشد و فقط پنهان شد.' }
}
