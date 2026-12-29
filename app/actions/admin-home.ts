'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import type { AdminActionState } from '@/app/actions/admin-products'
import { audit } from '@/lib/audit'
import { requireAdmin } from '@/lib/auth/dal'
import { db } from '@/lib/db'
import { LIST_HEADING_KEY } from '@/lib/settings'
import { textField, toLatinDigits } from '@/lib/validation'

/** What the home page puts forward: a list of products under a heading, and a gift per occasion. */

function refresh() {
  revalidatePath('/')
  revalidatePath('/admin/home')
}

const Heading = z.string().trim().min(1, 'عنوان لازمه.').max(40, 'عنوان باید کوتاه باشه.')

export async function saveListHeadingAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const admin = await requireAdmin()
  const parsed = Heading.safeParse(textField(formData, 'heading'))
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'ورودی نامعتبره.' }
  await db.setting.upsert({
    where: { key: LIST_HEADING_KEY },
    update: { value: parsed.data },
    create: { key: LIST_HEADING_KEY, value: parsed.data },
  })
  await audit(admin, 'home.list-heading', LIST_HEADING_KEY, { heading: parsed.data })
  refresh()
  return { ok: 'ذخیره شد.' }
}

const Change = z.object({
  productId: z.string().min(1, 'یه محصول انتخاب کن.'),
  change: z.enum(['add', 'up', 'down', 'remove']),
})

/** One change to the list, which is then numbered again from the top. */
export async function changeBestSellersAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const admin = await requireAdmin()
  const parsed = Change.safeParse({ productId: textField(formData, 'productId'), change: formData.get('change') })
  if (!parsed.success) return { error: 'یه محصول انتخاب کن.' }
  const { productId, change } = parsed.data

  const changed = await db.$transaction(async (tx) => {
    // One change at a time, so two people cannot number the list at once.
    await tx.$executeRaw`select pg_advisory_xact_lock(hashtext('best-sellers'))`
    const before = await tx.product.findMany({
      where: { bestSellerRank: { not: null } },
      orderBy: [{ bestSellerRank: 'asc' }, { id: 'asc' }],
      select: { id: true, slug: true },
    })
    const list = before.map((product) => product.id)
    const at = list.indexOf(productId)
    if (change === 'add') {
      if (at >= 0 || !(await tx.product.findUnique({ where: { id: productId }, select: { id: true } }))) return false
      list.push(productId)
    } else {
      if (at < 0) return false
      list.splice(at, 1)
      if (change === 'up') list.splice(Math.max(0, at - 1), 0, productId)
      if (change === 'down') list.splice(at + 1, 0, productId)
    }
    await tx.product.updateMany({ where: { bestSellerRank: { not: null } }, data: { bestSellerRank: null } })
    for (const [index, id] of list.entries()) {
      await tx.product.update({ where: { id }, data: { bestSellerRank: index + 1 } })
    }
    await audit(admin, 'home.best-sellers', productId, { change, count: list.length }, tx)
    return true
  })

  refresh()
  return changed ? { ok: 'ذخیره شد.' } : { error: 'فهرست عوض شده بود. دوباره نگاه کن.' }
}

const OccasionInput = z.object({
  id: z.string(),
  nameFa: z.string().trim().min(1, 'اسم مناسبت لازمه.').max(40, 'اسم مناسبت بلنده.'),
  lineFa: z.string().trim().max(120, 'توضیح باید کوتاه باشه.'),
  productId: z.string().min(1, 'یه هدیه انتخاب کن.'),
  sortOrder: z
    .string()
    .transform((value) => Number(toLatinDigits(value.trim() || '0')))
    .pipe(z.number('ترتیب باید عدد باشه.').int('ترتیب باید عدد باشه.').min(0).max(999)),
})

export async function saveOccasionAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const admin = await requireAdmin()
  const parsed = OccasionInput.safeParse(
    Object.fromEntries(['id', 'nameFa', 'lineFa', 'productId', 'sortOrder'].map((name) => [name, textField(formData, name)])),
  )
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'ورودی نامعتبره.' }
  const { id, ...data } = parsed.data

  const same = await db.occasion.findUnique({ where: { nameFa: data.nameFa }, select: { id: true } })
  if (same && same.id !== id) return { error: 'این مناسبت از قبل هست.' }
  if (!(await db.product.findUnique({ where: { id: data.productId }, select: { id: true } }))) {
    return { error: 'این محصول پیدا نشد.' }
  }
  if (id && !(await db.occasion.findUnique({ where: { id }, select: { id: true } }))) {
    return { error: 'این مناسبت پیدا نشد.' }
  }

  const saved = id
    ? await db.occasion.update({ where: { id }, data })
    : await db.occasion.create({ data })
  await audit(admin, 'home.occasion.save', saved.id, { nameFa: saved.nameFa, productId: saved.productId })
  refresh()
  return { ok: 'ذخیره شد.' }
}

export async function deleteOccasionAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const admin = await requireAdmin()
  const id = textField(formData, 'id')
  const { count } = await db.occasion.deleteMany({ where: { id } })
  if (!count) return { error: 'این مناسبت پیدا نشد.' }
  await audit(admin, 'home.occasion.delete', id)
  refresh()
  return { ok: 'حذف شد.' }
}
