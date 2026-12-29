import 'server-only'
import { z } from 'zod'
import type { Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { ON_SALE, PRODUCT_INCLUDE, toProduct } from '@/lib/catalog'
import type { Product } from '@/lib/catalog-types'
import { ok, type Result } from '@/lib/result'
import { invalid } from '@/lib/validation'

/** Reading the catalogue. Public: every active product is visible to anyone. */

const SearchInput = z.object({
  /** Every word has to appear in the name or the description. */
  text: z.string().trim().max(100).optional(),
  /** The slug of a category. */
  category: z.string().trim().max(60).optional(),
  occasionFa: z.string().trim().max(60).optional(),
  maxPriceToman: z.number().int().min(0).optional(),
  inStockOnly: z.boolean().default(false),
  take: z.number().int().min(1).max(50).default(20),
})

export async function searchProducts(
  input: z.input<typeof SearchInput>,
): Promise<Result<Product[]>> {
  const parsed = SearchInput.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)
  const { text, category, occasionFa, maxPriceToman, inStockOnly, take } = parsed.data

  const variant: Prisma.ProductVariantWhereInput = {
    isActive: true,
    ...(maxPriceToman !== undefined ? { priceToman: { lte: maxPriceToman } } : {}),
    ...(inStockOnly ? { stock: { gt: 0 } } : {}),
  }
  const words = text?.split(/\s+/).filter(Boolean) ?? []

  const rows = await db.product.findMany({
    where: {
      ...ON_SALE,
      category: { isActive: true, ...(category ? { slug: category } : {}) },
      ...(occasionFa ? { occasionsFa: { has: occasionFa } } : {}),
      variants: { some: variant },
      AND: words.map((word) => ({
        OR: [
          { nameFa: { contains: word, mode: 'insensitive' as const } },
          { descriptionFa: { contains: word, mode: 'insensitive' as const } },
        ],
      })),
    },
    include: PRODUCT_INCLUDE,
    orderBy: [{ category: { sortOrder: 'asc' } }, { sortOrder: 'asc' }],
    take,
  })
  return ok(rows.map(toProduct))
}

/** One product by its slug; `null` when there is no such product on sale. */
export async function readProduct(slug: string): Promise<Result<Product | null>> {
  const parsed = z.string().min(1).max(200).safeParse(slug)
  if (!parsed.success) return invalid(parsed.error)
  const row = await db.product.findFirst({
    where: { slug: parsed.data, ...ON_SALE },
    include: PRODUCT_INCLUDE,
  })
  return ok(row ? toProduct(row) : null)
}

/** Live stock and price of one variant; `null` when it is not on sale. */
export async function checkStock(
  variantId: string,
): Promise<Result<{ stock: number; priceToman: number; isDigital: boolean } | null>> {
  const parsed = z.string().min(1).max(200).safeParse(variantId)
  if (!parsed.success) return invalid(parsed.error)
  const row = await db.productVariant.findFirst({
    where: { id: parsed.data, isActive: true, product: ON_SALE },
    select: { stock: true, priceToman: true, product: { select: { isDigital: true } } },
  })
  return ok(row && { stock: row.stock, priceToman: row.priceToman, isDigital: row.product.isDigital })
}
