import 'server-only'
import { randomBytes } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { moved, type Move } from '@/lib/reorder'

/** What the panel's product and category actions share. */

type Tx = Prisma.TransactionClient

export const TX = { timeout: 20_000, maxWait: 10_000 }

/** One change at a time to the same list, so two people cannot number it at once. */
export const lockList = (tx: Tx, name: string) =>
  tx.$executeRaw`select pg_advisory_xact_lock(hashtext(${name}))`

/** Moves one row and numbers the list again, writing only the rows that changed. */
export async function saveOrder(
  rows: { id: string; sortOrder: number }[],
  id: string,
  move: Move,
  write: (id: string, sortOrder: number) => Promise<unknown>,
): Promise<boolean> {
  const order = moved(rows.map((row) => row.id), id, move)
  if (!order) return false
  const before = new Map(rows.map((row) => [row.id, row.sortOrder]))
  for (const [index, rowId] of order.entries()) {
    if (before.get(rowId) !== index) await write(rowId, index)
  }
  return true
}

/** For a product or category whose latin address nobody typed. */
export const newSlug = (prefix: 'p' | 'c') => `${prefix}-${randomBytes(4).toString('hex')}`

/**
 * Whether anything here was ever ordered. Orders keep the product's slug and,
 * while it exists, its variant.
 */
export async function wasOrdered(tx: Tx, product: { id: string; slug: string }): Promise<boolean> {
  const items = await tx.orderItem.count({
    where: { OR: [{ productSlug: product.slug }, { variant: { productId: product.id } }] },
  })
  return items > 0 || (await tx.digitalGrant.count({ where: { productId: product.id } })) > 0
}

type Options = Record<string, string>
export const optionsOf = (variant: { options: Prisma.JsonValue }) => (variant.options ?? {}) as Options

/** Two variants with the same values cannot be told apart by a buyer. */
export function hasTwins(all: Options[], labels: string[]): boolean {
  const keys = all.map((options) => JSON.stringify(labels.map((label) => options[label] ?? '')))
  return new Set(keys).size < keys.length
}

/**
 * The values a buyer chooses from are the ones the variants have, in the order
 * the variants are in. Called after every change to them.
 */
export async function syncOptionValues(tx: Tx, productId: string) {
  const groups = await tx.productOptionGroup.findMany({ where: { productId }, include: { values: true } })
  const variants = await tx.productVariant.findMany({ where: { productId }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] })
  for (const group of groups) {
    const wanted = [...new Set(variants.map((variant) => optionsOf(variant)[group.label]).filter(Boolean))]
    const now = [...group.values].sort((a, b) => a.sortOrder - b.sortOrder).map((row) => row.value)
    if (JSON.stringify(wanted) === JSON.stringify(now)) continue
    await tx.productOptionValue.deleteMany({ where: { groupId: group.id } })
    await tx.productOptionValue.createMany({
      data: wanted.map((value, sortOrder) => ({ groupId: group.id, value, sortOrder })),
    })
  }
}
