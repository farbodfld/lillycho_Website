import 'server-only'
import { z } from 'zod'
import type { Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { PRODUCT_INCLUDE, toProduct } from '@/lib/catalog'
import type { Product, ProductFacts } from '@/lib/catalog-types'
import { ok, type Result } from '@/lib/result'
import { invalid } from '@/lib/validation'

/** Reading the catalogue. Public: every active product is visible to anyone. */

export type ProductDetails = Product & { facts: ProductFacts }
type Row = Prisma.ProductGetPayload<{ include: typeof PRODUCT_INCLUDE }>

const withFacts = (row: Row): ProductDetails => ({
  ...toProduct(row),
  facts: {
    occasionsFa: row.occasionsFa,
    tasteFa: row.tasteFa,
    typeFa: row.typeFa,
    weightGrams: row.weightGrams,
    ingredientsFa: row.ingredientsFa,
    allergensFa: row.allergensFa,
    storageFa: row.storageFa,
  },
})

const SearchInput = z.object({
  /** Every word has to appear in the name or the description. */
  text: z.string().trim().max(100).optional(),
  category: z.enum(['crystals', 'chocolates', 'courses']).optional(),
  occasionFa: z.string().trim().max(60).optional(),
  maxPriceToman: z.number().int().min(0).optional(),
  inStockOnly: z.boolean().default(false),
  take: z.number().int().min(1).max(50).default(20),
})

export async function searchProducts(
  input: z.input<typeof SearchInput>,
): Promise<Result<ProductDetails[]>> {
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
      isActive: true,
      ...(category ? { category: { slug: category } } : {}),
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
  return ok(rows.map(withFacts))
}

/** One product by its slug; `null` when there is no such product on sale. */
export async function readProduct(slug: string): Promise<Result<ProductDetails | null>> {
  const parsed = z.string().min(1).max(200).safeParse(slug)
  if (!parsed.success) return invalid(parsed.error)
  const row = await db.product.findFirst({
    where: { slug: parsed.data, isActive: true },
    include: PRODUCT_INCLUDE,
  })
  return ok(row ? withFacts(row) : null)
}

/** Live stock and price of one variant; `null` when it is not on sale. */
export async function checkStock(
  variantId: string,
): Promise<Result<{ stock: number; priceToman: number } | null>> {
  const parsed = z.string().min(1).max(200).safeParse(variantId)
  if (!parsed.success) return invalid(parsed.error)
  return ok(
    await db.productVariant.findFirst({
      where: { id: parsed.data, isActive: true, product: { isActive: true } },
      select: { stock: true, priceToman: true },
    }),
  )
}
