import 'server-only'
import { z } from 'zod'
import { db } from '@/lib/db'
import { allow } from '@/lib/rate-limit'
import { fail, ok, TOO_MANY, type Result } from '@/lib/result'
import type { Shopper } from '@/lib/shop/shopper'
import { invalid, mobile } from '@/lib/validation'

const text = (max: number) => z.string().trim().max(max).optional()

const CustomOrderInput = z.object({
  occasion: text(60),
  productType: text(60),
  chocolateTypes: z.array(z.string().trim().max(40)).max(10).optional(),
  fillings: text(400),
  crystalFlavours: text(400),
  quantity: text(200),
  packaging: text(400),
  cardMessage: text(600),
  deliveryDateFa: text(60),
  city: text(80),
  shippingMethod: text(60),
  budget: text(120),
  referenceNote: text(800),
  name: z.string('اسمت رو بنویس.').trim().min(2, 'اسمت رو بنویس.').max(80),
  phone: mobile,
  instagram: text(60),
})

/**
 * Records a request for something bespoke in the admin inbox. It is a request
 * for a quote: nothing is priced or sold here.
 */
export async function createCustomOrderRequest(
  shopper: Shopper,
  input: unknown,
): Promise<Result<{ reference: string }>> {
  const parsed = CustomOrderInput.safeParse(input)
  if (!parsed.success) return invalid(parsed.error, 'یکی از قسمت‌ها کامل نیست یا خیلی طولانیه.')
  const { chocolateTypes, name, phone, ...details } = parsed.data

  if (!(await allow({ 'custom-order.phone': phone, 'custom-order.ip': shopper.ip }))) {
    return fail(TOO_MANY)
  }

  const known = Object.fromEntries(Object.entries(details).map(([key, value]) => [key, value || null]))
  const request = await db.customOrderRequest.create({
    data: { ...known, userId: shopper.userId, chocolateTypes: chocolateTypes ?? [], name, phone },
  })
  // Short and quotable, like an order number.
  return ok({ reference: `CO-${request.id.slice(-6).toUpperCase()}` })
}
