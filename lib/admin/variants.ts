import 'server-only'
import { revalidatePath } from 'next/cache'
import { after } from 'next/server'
import type { Prisma } from '@prisma/client'
import { attempt, Refused, TX, type AdminActionState, type Staff } from '@/lib/admin/attempt'
import { audit } from '@/lib/audit'
import { db } from '@/lib/db'
import { notifyRestock } from '@/lib/notify'
import { revalidateStorefront } from '@/lib/revalidate'

export interface VariantChange {
  variantId: string
  /** What it becomes. Anything left out stays. */
  to: { priceToman?: number; stock?: number; isActive?: boolean }
  /** What it has to be right now, or nothing is written. */
  only?: { priceToman?: number; stock?: number }
}

const CHANGED = 'موجودی همین الان عوض شد (شاید سفارشی ثبت شده). صفحه رو تازه کن و دوباره بنویس.'

/**
 * Price, stock and visibility of variants: all of the changes or none.
 *
 * Stock going from zero to anything positive tells everyone on the «خبرم کن»
 * list. `first` runs in the same transaction, before anything is written.
 *
 * The caller has checked that `staff` may do this.
 */
export async function changeVariants(
  staff: Staff,
  changes: VariantChange[],
  { first, changedMeanwhile = CHANGED }: { first?: (tx: Prisma.TransactionClient) => Promise<void>; changedMeanwhile?: string } = {},
): Promise<AdminActionState> {
  const rows = await db.productVariant.findMany({
    where: { id: { in: changes.map((change) => change.variantId) } },
    include: { product: { select: { slug: true } } },
  })
  const found = new Map(rows.map((row) => [row.id, row]))
  if (!changes.length || changes.some((change) => !found.has(change.variantId))) return { error: 'این واریانت پیدا نشد.' }

  const refused = await attempt(() =>
    db.$transaction(async (tx) => {
      await first?.(tx)
      // In one order everywhere, as checkout does, so two cannot deadlock.
      for (const { variantId, to, only } of [...changes].sort((a, b) => (a.variantId < b.variantId ? -1 : 1))) {
        const before = found.get(variantId)!
        const { count } = await tx.productVariant.updateMany({ where: { id: variantId, ...only }, data: to })
        if (!count) throw new Refused(changedMeanwhile)
        await audit(staff, 'variant.update', variantId, {
          product: before.product.slug,
          from: { priceToman: before.priceToman, stock: before.stock, isActive: before.isActive },
          to,
        }, tx)
      }
    }, TX),
  )
  if (refused) return refused

  for (const { variantId, to, only } of changes) {
    const before = only?.stock ?? found.get(variantId)!.stock
    if (to.stock !== undefined && before <= 0 && to.stock > 0) after(() => notifyRestock(variantId))
  }
  await revalidateStorefront(rows.map((row) => row.product.slug))
  revalidatePath('/admin/products')
  return { ok: 'ذخیره شد.' }
}
