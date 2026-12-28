'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/lib/db'
import { audit } from '@/lib/audit'
import { requireAdmin } from '@/lib/auth/dal'
import { toLatinDigits } from '@/lib/validation'
import type { AdminActionState } from '@/app/actions/admin-products'

/**
 * Store-wide settings the brand runs without a deploy: discount codes,
 * shipping methods, and the bank card shown for card-to-card payment.
 *
 * Every action starts with `requireAdmin()`. Server Actions are reachable by a
 * direct POST, so a form only appearing inside /admin is not authorization.
 */

/** Form text → integer or undefined, tolerating Persian digits and separators. */
const optionalInt = z.preprocess((value) => {
  if (typeof value !== 'string') return undefined
  const cleaned = toLatinDigits(value).replace(/[,٬\s]/g, '')
  return cleaned === '' ? undefined : Number(cleaned)
}, z.number().int().min(0).max(1_000_000_000).optional())

const requiredInt = z.preprocess((value) => {
  if (typeof value !== 'string') return value
  return Number(toLatinDigits(value).replace(/[,٬\s]/g, ''))
}, z.number().int().min(0).max(1_000_000_000))

const optionalDate = z.preprocess((value) => {
  if (typeof value !== 'string' || value.trim() === '') return undefined
  return new Date(value)
}, z.date().optional())

const field = (formData: FormData, name: string) => {
  const value = formData.get(name)
  return typeof value === 'string' ? value : undefined
}

// ─── Coupons ────────────────────────────────────────────────────────────────

const CouponInput = z
  .object({
    id: z.string().optional(),
    code: z
      .string()
      .trim()
      .min(3, 'کد حداقل ۳ حرف باشه.')
      .max(32)
      .regex(/^[A-Za-z0-9_-]+$/, 'کد فقط حروف انگلیسی، عدد، خط تیره.')
      .transform((v) => v.toUpperCase()),
    type: z.enum(['PERCENT', 'FIXED']),
    value: requiredInt,
    minSubtotalToman: optionalInt,
    maxUses: optionalInt,
    startsAt: optionalDate,
    endsAt: optionalDate,
    isActive: z.boolean(),
  })
  .refine((c) => c.value > 0, { message: 'مقدار تخفیف باید بیشتر از صفر باشه.' })
  .refine((c) => c.type !== 'PERCENT' || c.value <= 100, {
    message: 'درصد تخفیف نمی‌تونه از ۱۰۰ بیشتر باشه.',
  })
  .refine((c) => !c.startsAt || !c.endsAt || c.startsAt < c.endsAt, {
    message: 'تاریخ پایان باید بعد از شروع باشه.',
  })

export async function saveCouponAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await requireAdmin()

  const parsed = CouponInput.safeParse({
    id: field(formData, 'id') || undefined,
    code: field(formData, 'code') ?? '',
    type: field(formData, 'type'),
    value: field(formData, 'value') ?? '',
    minSubtotalToman: field(formData, 'minSubtotalToman'),
    maxUses: field(formData, 'maxUses'),
    startsAt: field(formData, 'startsAt'),
    endsAt: field(formData, 'endsAt'),
    isActive: formData.get('isActive') === 'on',
  })
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'ورودی نامعتبره.' }

  const { id, ...data } = parsed.data
  const values = {
    ...data,
    minSubtotalToman: data.minSubtotalToman ?? null,
    maxUses: data.maxUses ?? null,
    startsAt: data.startsAt ?? null,
    endsAt: data.endsAt ?? null,
  }

  const clash = await db.coupon.findUnique({ where: { code: values.code } })
  if (clash && clash.id !== id) return { error: 'این کد قبلاً ساخته شده.' }

  const saved = id
    ? await db.coupon.update({ where: { id }, data: values })
    : await db.coupon.create({ data: values })
  await audit(admin, 'coupon.save', saved.id, {
    code: saved.code,
    type: saved.type,
    value: saved.value,
    maxUses: saved.maxUses,
    isActive: saved.isActive,
  })

  revalidatePath('/admin/coupons')
  return { ok: id ? 'ذخیره شد.' : `کد ${values.code} ساخته شد.` }
}

export async function deleteCouponAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await requireAdmin()
  const id = field(formData, 'id')
  if (!id) return { error: 'ورودی نامعتبره.' }

  // A code that has been used is history on someone's invoice; it is switched
  // off rather than deleted, so the order keeps pointing at something real.
  const used = await db.order.count({ where: { couponId: id } })
  if (used > 0) {
    await db.coupon.update({ where: { id }, data: { isActive: false } })
    await audit(admin, 'coupon.save', id, { isActive: false })
    revalidatePath('/admin/coupons')
    return { ok: 'این کد توی سفارش‌ها استفاده شده، پس به‌جای حذف غیرفعال شد.' }
  }

  const deleted = await db.coupon.delete({ where: { id } })
  await audit(admin, 'coupon.delete', id, { code: deleted.code })
  revalidatePath('/admin/coupons')
  return { ok: 'حذف شد.' }
}

// ─── Shipping methods ───────────────────────────────────────────────────────

const ShippingInput = z
  .object({
    id: z.string().optional(),
    nameFa: z.string().trim().min(2, 'اسم روش ارسال رو بنویس.').max(60),
    descriptionFa: z.string().trim().max(200).optional(),
    costToman: requiredInt,
    freeOverToman: optionalInt,
    estimatedDaysMin: requiredInt,
    estimatedDaysMax: requiredInt,
    sortOrder: optionalInt,
    isActive: z.boolean(),
  })
  .refine((s) => s.estimatedDaysMin <= s.estimatedDaysMax, {
    message: 'حداقل روز نمی‌تونه از حداکثر بیشتر باشه.',
  })

export async function saveShippingMethodAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await requireAdmin()

  const parsed = ShippingInput.safeParse({
    id: field(formData, 'id') || undefined,
    nameFa: field(formData, 'nameFa') ?? '',
    descriptionFa: field(formData, 'descriptionFa'),
    costToman: field(formData, 'costToman') ?? '0',
    freeOverToman: field(formData, 'freeOverToman'),
    estimatedDaysMin: field(formData, 'estimatedDaysMin') ?? '',
    estimatedDaysMax: field(formData, 'estimatedDaysMax') ?? '',
    sortOrder: field(formData, 'sortOrder'),
    isActive: formData.get('isActive') === 'on',
  })
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'ورودی نامعتبره.' }

  const { id, ...data } = parsed.data
  const values = {
    ...data,
    descriptionFa: data.descriptionFa || null,
    freeOverToman: data.freeOverToman ?? null,
    sortOrder: data.sortOrder ?? 0,
  }

  const saved = id
    ? await db.shippingMethod.update({ where: { id }, data: values })
    : await db.shippingMethod.create({ data: values })
  await audit(admin, 'shipping.save', saved.id, {
    nameFa: saved.nameFa,
    costToman: saved.costToman,
    freeOverToman: saved.freeOverToman,
    isActive: saved.isActive,
  })

  revalidatePath('/admin/shipping')
  revalidatePath('/checkout')
  return { ok: 'ذخیره شد.' }
}

// ─── Settings ───────────────────────────────────────────────────────────────

const BankCardInput = z.object({
  cardNumber: z
    .string()
    .transform((v) => toLatinDigits(v).replace(/[\s-]/g, ''))
    .refine((v) => v === '' || /^\d{16}$/.test(v), 'شماره کارت باید ۱۶ رقم باشه.'),
  cardHolder: z.string().trim().max(80),
  bankNameFa: z.string().trim().max(40),
  noteFa: z.string().trim().max(300),
})

/**
 * The card customers transfer to. Until this is filled in, card-to-card orders
 * show a "we'll send the card number" message instead of an empty card.
 */
export async function saveBankCardAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await requireAdmin()

  const parsed = BankCardInput.safeParse({
    cardNumber: field(formData, 'cardNumber') ?? '',
    cardHolder: field(formData, 'cardHolder') ?? '',
    bankNameFa: field(formData, 'bankNameFa') ?? '',
    noteFa: field(formData, 'noteFa') ?? '',
  })
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'ورودی نامعتبره.' }

  await db.setting.upsert({
    where: { key: 'payment.card_to_card' },
    update: { value: parsed.data },
    create: { key: 'payment.card_to_card', value: parsed.data },
  })
  // Where customers send money: worth knowing who changed it, and to what.
  await audit(admin, 'bank-card.save', 'payment.card_to_card', {
    lastFour: parsed.data.cardNumber.slice(-4),
    cardHolder: parsed.data.cardHolder,
  })

  revalidatePath('/admin/settings')
  return { ok: 'ذخیره شد.' }
}
