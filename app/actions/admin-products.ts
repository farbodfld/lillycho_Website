'use server'

import { revalidatePath } from 'next/cache'
import { after } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireAdmin } from '@/lib/auth/dal'
import { notifyRestock } from '@/lib/notify'
import { audit } from '@/lib/audit'
import { revalidateStorefront } from '@/lib/revalidate'
import { sanitizeDescription } from '@/lib/sanitize-html'
import { MAX_UPLOAD_BYTES, storeProductPhoto, UploadError } from '@/lib/storage'
import { treatPhoto } from '@/lib/product-photo'
import { TILES, type JewelName } from '@/lib/catalog-types'
import { toLatinDigits } from '@/lib/validation'

/**
 * Admin product operations.
 *
 * The storefront is prerendered, so every write here names the product it
 * changed, and lib/revalidate.ts knows which pages show it. Every write is also
 * recorded in the audit log.
 */

export interface AdminActionState {
  error?: string
  ok?: string
}

async function revalidateProduct(slug: string) {
  await revalidateStorefront([slug])
  revalidatePath('/admin/products')
}

/** Digits in any script, with separators. An empty field is a mistake, not zero. */
const count = (max: number) =>
  z
    .string()
    .transform((v) => toLatinDigits(v).replace(/[,٬\s]/g, ''))
    .pipe(z.string().regex(/^\d+$/))
    .transform(Number)
    .pipe(z.number().int().max(max))

const VariantInput = z.object({
  variantId: z.string().min(1),
  priceToman: count(1_000_000_000),
  stock: count(100_000),
  isActive: z.coerce.boolean().optional(),
})

/**
 * Price and stock for one variant.
 *
 * Taking stock from zero to anything positive tells everyone on the «خبرم کن»
 * list — that list is the whole reason out-of-stock flavours keep their page.
 */
export async function updateVariantAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await requireAdmin()

  const parsed = VariantInput.safeParse({
    variantId: formData.get('variantId'),
    priceToman: formData.get('priceToman'),
    stock: formData.get('stock'),
    isActive: formData.get('isActive') === 'on',
  })
  if (!parsed.success) return { error: 'قیمت و موجودی باید عدد درست باشن.' }

  const { variantId, priceToman, stock, isActive } = parsed.data

  const before = await db.productVariant.findUnique({
    where: { id: variantId },
    include: { product: true },
  })
  if (!before) return { error: 'این واریانت پیدا نشد.' }

  const values = { priceToman, stock, isActive: isActive ?? before.isActive }
  await db.$transaction(async (tx) => {
    await tx.productVariant.update({ where: { id: variantId }, data: values })
    await audit(admin, 'variant.update', variantId, {
      product: before.product.slug,
      from: { priceToman: before.priceToman, stock: before.stock, isActive: before.isActive },
      to: values,
    }, tx)
  })

  if (before.stock <= 0 && stock > 0) after(() => notifyRestock(variantId))

  await revalidateProduct(before.product.slug)
  return { ok: 'ذخیره شد.' }
}

/** Null when it is empty: unknown, so the page says nothing about it. */
const fact = z
  .string()
  .max(2000, 'این متن خیلی بلنده.')
  .transform((v) => v.replace(/\r\n/g, '\n').trim() || null)
  .optional()

const ProductInput = z.object({
  productId: z.string().min(1),
  nameFa: z.string().trim().min(1, 'اسم محصول لازمه.'),
  descriptionHtml: z.string().max(20_000).optional(),
  pieceCount: z.string().optional(),
  sizeFa: fact,
  ingredientsFa: fact,
  allergensFa: fact,
  storageFa: fact,
  accent: z.enum(Object.keys(TILES) as [JewelName, ...JewelName[]], 'رنگ پس‌زمینه رو انتخاب کن.'),
  isActive: z.coerce.boolean().optional(),
})

export async function updateProductAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await requireAdmin()

  const parsed = ProductInput.safeParse({
    productId: formData.get('productId'),
    nameFa: formData.get('nameFa'),
    descriptionHtml: formData.get('descriptionHtml'),
    pieceCount: formData.get('pieceCount'),
    sizeFa: formData.get('sizeFa') ?? undefined,
    ingredientsFa: formData.get('ingredientsFa') ?? undefined,
    allergensFa: formData.get('allergensFa') ?? undefined,
    storageFa: formData.get('storageFa') ?? undefined,
    accent: formData.get('accent'),
    isActive: formData.get('isActive') === 'on',
  })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'ورودی نامعتبره.' }
  }

  const { productId, nameFa, descriptionHtml, pieceCount, accent, isActive, ...facts } = parsed.data
  const pieces = pieceCount?.trim() ? Number(toLatinDigits(pieceCount)) : null
  if (pieces !== null && (!Number.isInteger(pieces) || pieces < 1)) {
    return { error: 'تعداد در بسته باید عدد باشه.' }
  }

  const product = await db.product.update({
    where: { id: productId },
    data: {
      nameFa,
      ...(descriptionHtml !== undefined
        ? { descriptionHtml: sanitizeDescription(descriptionHtml) }
        : {}),
      ...facts,
      pieceCount: pieces,
      accent,
      isActive: isActive ?? false,
    },
  })
  await audit(admin, 'product.update', productId, {
    product: product.slug,
    nameFa: product.nameFa,
    isActive: product.isActive,
  })

  await revalidateProduct(product.slug)
  return { ok: 'محصول ذخیره شد.' }
}

/** The prepared copy, or null when the photo does not suit a tile. */
async function prepare(file: File): Promise<Buffer | null> {
  // An unreadable file is refused where it is stored, with a message.
  return treatPhoto(Buffer.from(await file.arrayBuffer())).catch(() => null)
}

/** Shows what a photo will look like before it is stored anywhere. */
export async function previewPhotoAction(formData: FormData): Promise<{ tile: string | null }> {
  await requireAdmin()
  const file = formData.get('image')
  if (!(file instanceof File) || file.size > MAX_UPLOAD_BYTES) return { tile: null }
  const treated = await prepare(file)
  return { tile: treated && `data:image/webp;base64,${treated.toString('base64')}` }
}

const PhotoInput = z.object({ imageId: z.string().min(1), useOriginal: z.enum(['yes', 'no']) })

/** Switches one photo between its prepared copy and the original. */
export async function choosePhotoAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const admin = await requireAdmin()
  const parsed = PhotoInput.safeParse({ imageId: formData.get('imageId'), useOriginal: formData.get('useOriginal') })
  if (!parsed.success) return { error: 'ورودی نامعتبره.' }
  const image = await db.productImage.findUnique({ where: { id: parsed.data.imageId }, include: { product: true } })
  if (!image) return { error: 'این عکس پیدا نشد.' }

  const useOriginal = parsed.data.useOriginal === 'yes'
  await db.productImage.update({ where: { id: image.id }, data: { useOriginal } })
  await audit(admin, 'product.image.update', image.productId, { product: image.product.slug, useOriginal })
  await revalidateProduct(image.product.slug)
  return { ok: 'ذخیره شد.' }
}

export async function addProductImageAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await requireAdmin()

  const productId = String(formData.get('productId') ?? '')
  const file = formData.get('image')
  if (!(file instanceof File)) return { error: 'فایل عکس رو انتخاب کن.' }

  const product = await db.product.findUnique({
    where: { id: productId },
    include: { images: { orderBy: { sortOrder: 'desc' }, take: 1 } },
  })
  if (!product) return { error: 'محصول پیدا نشد.' }

  try {
    // The original first: it is what decides whether the file is a photo at all.
    const url = await storeProductPhoto(file)
    const treated = await prepare(file)
    const tileUrl = treated && (await storeProductPhoto(new File([new Uint8Array(treated)], 'tile.webp')))
    await db.productImage.create({
      data: {
        productId,
        url,
        tileUrl,
        useOriginal: formData.get('useOriginal') === 'yes',
        alt: `${product.nameFa} — لی‌لی‌چو`,
        sortOrder: (product.images[0]?.sortOrder ?? -1) + 1,
      },
    })
  } catch (cause) {
    if (cause instanceof UploadError) return { error: cause.message }
    console.error('[product image]', cause)
    return { error: 'آپلود عکس انجام نشد.' }
  }

  await audit(admin, 'product.image.add', productId, { product: product.slug })
  await revalidateProduct(product.slug)
  return { ok: 'عکس اضافه شد.' }
}

export async function deleteProductImageAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await requireAdmin()

  const imageId = String(formData.get('imageId') ?? '')
  const image = await db.productImage.findUnique({
    where: { id: imageId },
    include: { product: true },
  })
  if (!image) return { error: 'این عکس پیدا نشد.' }

  await db.productImage.delete({ where: { id: imageId } })
  await audit(admin, 'product.image.delete', image.productId, { product: image.product.slug })
  await revalidateProduct(image.product.slug)
  return { ok: 'عکس حذف شد.' }
}
