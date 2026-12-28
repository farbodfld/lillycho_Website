'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getSession, requireAdmin } from '@/lib/auth/dal'

/**
 * The two things customers ask for that are not an order yet: a bespoke quote,
 * and being told when a sold-out flavour returns.
 */

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹'
const toLatinDigits = (value: string) =>
  value.replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))

export interface RequestState {
  error?: string
  ok?: string
  reference?: string
}

const CustomOrderInput = z.object({
  occasion: z.string().trim().max(60).optional(),
  productType: z.string().trim().max(60).optional(),
  chocolateTypes: z.array(z.string().trim().max(40)).max(10).optional(),
  fillings: z.string().trim().max(400).optional(),
  crystalFlavours: z.string().trim().max(400).optional(),
  quantity: z.string().trim().max(200).optional(),
  packaging: z.string().trim().max(400).optional(),
  cardMessage: z.string().trim().max(600).optional(),
  deliveryDateFa: z.string().trim().max(60).optional(),
  city: z.string().trim().max(80).optional(),
  shippingMethod: z.string().trim().max(60).optional(),
  budget: z.string().trim().max(120).optional(),
  referenceNote: z.string().trim().max(800).optional(),
  name: z.string().trim().min(2, 'اسمت رو بنویس.'),
  phone: z
    .string()
    .transform(toLatinDigits)
    .refine((v) => /^09\d{9}$/.test(v.trim()), 'شماره موبایل باید با ۰۹ شروع بشه و ۱۱ رقم باشه.'),
  instagram: z.string().trim().max(60).optional(),
})

/**
 * A bespoke order request.
 *
 * It lands in the database and in the admin inbox rather than only in a
 * WhatsApp message, so nothing is lost when the brand is busy — but the
 * customer still gets the pre-written message to send, because that is how they
 * are used to talking to this brand.
 */
export async function submitCustomOrderAction(input: unknown): Promise<RequestState> {
  const parsed = CustomOrderInput.safeParse(input)
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'اطلاعات کامل نیست.' }
  }

  const data = parsed.data
  const session = await getSession()

  const request = await db.customOrderRequest.create({
    data: {
      userId: session?.user?.id ?? null,
      occasion: data.occasion || null,
      productType: data.productType || null,
      chocolateTypes: data.chocolateTypes ?? [],
      fillings: data.fillings || null,
      crystalFlavours: data.crystalFlavours || null,
      quantity: data.quantity || null,
      packaging: data.packaging || null,
      cardMessage: data.cardMessage || null,
      deliveryDateFa: data.deliveryDateFa || null,
      city: data.city || null,
      shippingMethod: data.shippingMethod || null,
      budget: data.budget || null,
      referenceNote: data.referenceNote || null,
      name: data.name,
      phone: toLatinDigits(data.phone).trim(),
      instagram: data.instagram || null,
    },
  })

  revalidatePath('/admin/custom-orders')
  // Short and quotable, like an order number.
  return { ok: 'درخواستت ثبت شد.', reference: `CO-${request.id.slice(-6).toUpperCase()}` }
}

const StockAlertInput = z.object({
  variantId: z.string().min(1),
  contact: z.string().trim().min(5, 'ایمیل یا شماره‌ات رو بنویس.').max(120),
})

/** «خبرم کن» — remember who to tell when this variant is back. */
export async function createStockAlertAction(input: unknown): Promise<RequestState> {
  const parsed = StockAlertInput.safeParse(input)
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'ورودی نامعتبره.' }
  }

  const { variantId, contact } = parsed.data
  const session = await getSession()

  const variant = await db.productVariant.findUnique({ where: { id: variantId } })
  if (!variant) return { error: 'این محصول پیدا نشد.' }
  if (variant.stock > 0) return { error: 'این محصول همین الان موجوده!' }

  // Asking twice is not an error; it is the same request.
  await db.stockAlert.upsert({
    where: { variantId_contact: { variantId, contact } },
    update: { notifiedAt: null, userId: session?.user?.id ?? null },
    create: { variantId, contact, userId: session?.user?.id ?? null },
  })

  return { ok: 'ثبت شد. به‌محض موجود شدن خبرت می‌کنیم 💜' }
}

const QuoteInput = z.object({
  requestId: z.string().min(1),
  status: z.enum(['NEW', 'QUOTED', 'ACCEPTED', 'REJECTED', 'CONVERTED']),
  quoteToman: z.string().optional(),
  adminNote: z.string().trim().max(1000).optional(),
})

export async function updateCustomOrderAction(
  _prev: RequestState,
  formData: FormData,
): Promise<RequestState> {
  await requireAdmin()

  const parsed = QuoteInput.safeParse(Object.fromEntries(formData))
  if (!parsed.success) return { error: 'ورودی نامعتبره.' }

  const { requestId, status, quoteToman, adminNote } = parsed.data
  const quote = quoteToman?.trim() ? Number(toLatinDigits(quoteToman).replace(/[,\s]/g, '')) : null

  if (quote !== null && !Number.isFinite(quote)) return { error: 'مبلغ پیشنهادی باید عدد باشه.' }

  await db.customOrderRequest.update({
    where: { id: requestId },
    data: {
      status,
      quoteToman: quote,
      adminNote: adminNote || null,
    },
  })

  revalidatePath('/admin/custom-orders')
  return { ok: 'ذخیره شد.' }
}
