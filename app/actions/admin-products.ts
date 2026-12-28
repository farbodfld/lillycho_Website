'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireAdmin } from '@/lib/auth/dal'
import { notifyRestock } from '@/lib/notify'
import { uploadFile, UploadError } from '@/lib/storage'

/**
 * Admin product operations.
 *
 * The storefront is prerendered, so every write here has to say which pages are
 * now stale. `revalidateProduct` is the single place that decides that, which
 * is why no caller has to remember the home page also lists products.
 */

export interface AdminActionState {
  error?: string
  ok?: string
}

async function revalidateProduct(slug?: string, categorySlug?: string) {
  revalidatePath('/')
  if (slug) revalidatePath(`/product/${slug}`)
  if (categorySlug) revalidatePath(`/category/${categorySlug}`)
  revalidatePath('/admin/products')
}

const VariantInput = z.object({
  variantId: z.string().min(1),
  priceToman: z.coerce.number().int().min(0).max(1_000_000_000),
  stock: z.coerce.number().int().min(0).max(100_000),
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
  await requireAdmin()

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
    include: { product: { include: { category: true } } },
  })
  if (!before) return { error: 'این واریانت پیدا نشد.' }

  await db.productVariant.update({
    where: { id: variantId },
    data: { priceToman, stock, isActive: isActive ?? before.isActive },
  })

  if (before.stock <= 0 && stock > 0) await notifyRestock(variantId)

  await revalidateProduct(before.product.slug, before.product.category.slug)
  return { ok: 'ذخیره شد.' }
}

const ProductInput = z.object({
  productId: z.string().min(1),
  nameFa: z.string().trim().min(1, 'اسم محصول لازمه.'),
  descriptionHtml: z.string().max(20_000).optional(),
  pieceCount: z.string().optional(),
  isActive: z.coerce.boolean().optional(),
})

export async function updateProductAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  await requireAdmin()

  const parsed = ProductInput.safeParse({
    productId: formData.get('productId'),
    nameFa: formData.get('nameFa'),
    descriptionHtml: formData.get('descriptionHtml'),
    pieceCount: formData.get('pieceCount'),
    isActive: formData.get('isActive') === 'on',
  })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'ورودی نامعتبره.' }
  }

  const { productId, nameFa, descriptionHtml, pieceCount, isActive } = parsed.data
  const pieces = pieceCount?.trim() ? Number(pieceCount) : null

  const product = await db.product.update({
    where: { id: productId },
    data: {
      nameFa,
      ...(descriptionHtml !== undefined ? { descriptionHtml } : {}),
      pieceCount: Number.isFinite(pieces) ? pieces : null,
      isActive: isActive ?? false,
    },
    include: { category: true },
  })

  await revalidateProduct(product.slug, product.category.slug)
  return { ok: 'محصول ذخیره شد.' }
}

export async function addProductImageAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  await requireAdmin()

  const productId = String(formData.get('productId') ?? '')
  const file = formData.get('image')
  if (!(file instanceof File)) return { error: 'فایل عکس رو انتخاب کن.' }

  const product = await db.product.findUnique({
    where: { id: productId },
    include: { category: true, images: { orderBy: { sortOrder: 'desc' }, take: 1 } },
  })
  if (!product) return { error: 'محصول پیدا نشد.' }

  try {
    const url = await uploadFile(file, 'products')
    await db.productImage.create({
      data: {
        productId,
        url,
        alt: `${product.nameFa} — لی‌لی‌چو`,
        sortOrder: (product.images[0]?.sortOrder ?? -1) + 1,
      },
    })
  } catch (cause) {
    if (cause instanceof UploadError) return { error: cause.message }
    console.error('[product image]', cause)
    return { error: 'آپلود عکس انجام نشد.' }
  }

  await revalidateProduct(product.slug, product.category.slug)
  return { ok: 'عکس اضافه شد.' }
}

export async function deleteProductImageAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  await requireAdmin()

  const imageId = String(formData.get('imageId') ?? '')
  const image = await db.productImage.findUnique({
    where: { id: imageId },
    include: { product: { include: { category: true } } },
  })
  if (!image) return { error: 'این عکس پیدا نشد.' }

  await db.productImage.delete({ where: { id: imageId } })
  await revalidateProduct(image.product.slug, image.product.category.slug)
  return { ok: 'عکس حذف شد.' }
}
