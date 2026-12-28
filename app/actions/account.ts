'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireUser } from '@/lib/auth/dal'

/**
 * The customer's own data. Every action scopes its writes to the signed-in
 * user's id — an address id from the form is only ever matched together with
 * `userId`, so nobody can edit someone else's address by guessing an id.
 */

export interface AccountState {
  error?: string
  ok?: string
}

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹'
const toLatinDigits = (value: string) =>
  value.replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))

const phone = z
  .string()
  .transform((v) => toLatinDigits(v).trim())
  .refine((v) => /^09\d{9}$/.test(v), 'شماره موبایل باید با ۰۹ شروع بشه و ۱۱ رقم باشه.')

const field = (formData: FormData, name: string) => {
  const value = formData.get(name)
  return typeof value === 'string' ? value : ''
}

const ProfileInput = z.object({
  name: z.string().trim().min(2, 'اسمت رو بنویس.').max(80),
  phone: phone.or(z.literal('')),
})

/** Google gives us a name and email; the phone number is completed here. */
export async function updateProfileAction(
  _prev: AccountState,
  formData: FormData,
): Promise<AccountState> {
  const user = await requireUser()

  const parsed = ProfileInput.safeParse({ name: field(formData, 'name'), phone: field(formData, 'phone') })
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'ورودی نامعتبره.' }

  await db.user.update({
    where: { id: user.id },
    data: { name: parsed.data.name, phone: parsed.data.phone || null },
  })

  revalidatePath('/account')
  return { ok: 'ذخیره شد.' }
}

const AddressInput = z.object({
  id: z.string().optional(),
  fullName: z.string().trim().min(2, 'اسم گیرنده رو بنویس.').max(80),
  phone,
  province: z.string().trim().min(2, 'استان رو بنویس.').max(40),
  city: z.string().trim().min(2, 'شهر رو بنویس.').max(60),
  line1: z.string().trim().min(5, 'آدرس رو کامل بنویس.').max(400),
  postalCode: z
    .string()
    .transform((v) => toLatinDigits(v).replace(/[\s-]/g, ''))
    .refine((v) => v === '' || /^\d{10}$/.test(v), 'کد پستی ۱۰ رقمه.'),
})

export async function saveAddressAction(
  _prev: AccountState,
  formData: FormData,
): Promise<AccountState> {
  const user = await requireUser()

  const parsed = AddressInput.safeParse({
    id: field(formData, 'id') || undefined,
    fullName: field(formData, 'fullName'),
    phone: field(formData, 'phone'),
    province: field(formData, 'province'),
    city: field(formData, 'city'),
    line1: field(formData, 'line1'),
    postalCode: field(formData, 'postalCode'),
  })
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'ورودی نامعتبره.' }

  const { id, ...data } = parsed.data
  const values = { ...data, postalCode: data.postalCode || null }

  if (id) {
    const { count } = await db.address.updateMany({ where: { id, userId: user.id }, data: values })
    if (count === 0) return { error: 'این آدرس پیدا نشد.' }
  } else {
    const existing = await db.address.count({ where: { userId: user.id } })
    if (existing >= 10) return { error: 'حداکثر ۱۰ آدرس می‌تونی ذخیره کنی.' }
    await db.address.create({ data: { ...values, userId: user.id, isDefault: existing === 0 } })
  }

  revalidatePath('/account/addresses')
  return { ok: 'آدرس ذخیره شد.' }
}

export async function deleteAddressAction(
  _prev: AccountState,
  formData: FormData,
): Promise<AccountState> {
  const user = await requireUser()
  const id = field(formData, 'id')

  const address = await db.address.findFirst({ where: { id, userId: user.id } })
  if (!address) return { error: 'این آدرس پیدا نشد.' }

  await db.address.delete({ where: { id: address.id } })

  // Something should always be the default while any address exists.
  if (address.isDefault) {
    const next = await db.address.findFirst({
      where: { userId: user.id },
      orderBy: { updatedAt: 'desc' },
    })
    if (next) await db.address.update({ where: { id: next.id }, data: { isDefault: true } })
  }

  revalidatePath('/account/addresses')
  return { ok: 'حذف شد.' }
}

export async function setDefaultAddressAction(
  _prev: AccountState,
  formData: FormData,
): Promise<AccountState> {
  const user = await requireUser()
  const id = field(formData, 'id')

  const address = await db.address.findFirst({ where: { id, userId: user.id } })
  if (!address) return { error: 'این آدرس پیدا نشد.' }

  await db.$transaction([
    db.address.updateMany({ where: { userId: user.id }, data: { isDefault: false } }),
    db.address.update({ where: { id: address.id }, data: { isDefault: true } }),
  ])

  revalidatePath('/account/addresses')
  return { ok: 'آدرس پیش‌فرض عوض شد.' }
}
