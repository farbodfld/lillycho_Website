import { createHmac, randomBytes, randomUUID } from 'node:crypto'
import { db } from '@/lib/db'
import { visitor, type Visitor } from './context'

/** Every row a test file makes carries its run id, and `cleanUp` removes them. */
const RUN = randomBytes(4).toString('hex')
const uid = () => `t_${RUN}_${randomBytes(6).toString('hex')}`

const phones: string[] = []
export const testPhone = () => {
  const phone = `09${String(Math.floor(Math.random() * 1e9)).padStart(9, '0')}`
  phones.push(phone)
  return phone
}
export const testEmail = () => `${uid()}@lillycho.test`
export const T = '"test"'

export async function makeProduct(
  options: { stock?: number; price?: number; digital?: boolean; variants?: number; min?: number } = {},
) {
  const category = await db.category.findUniqueOrThrow({
    where: { slug: options.digital ? 'courses' : 'chocolates' },
  })
  const slug = uid()
  const product = await db.product.create({
    data: {
      slug,
      nameFa: `محصول تست ${slug}`,
      isDigital: options.digital ?? false,
      minQuantity: options.min ?? 1,
      categoryId: category.id,
      variants: {
        create: Array.from({ length: options.variants ?? 1 }, (_, i) => ({
          priceToman: options.price ?? 100_000,
          stock: options.stock ?? 5,
          isDefault: i === 0,
        })),
      },
    },
    include: { variants: true },
  })
  return { slug, productId: product.id, variantId: product.variants[0].id }
}

export const stockOf = async (variantId: string) =>
  (await db.productVariant.findUniqueOrThrow({ where: { id: variantId } })).stock

/** A guest whose cart already holds something. */
export async function guestWithCart(variantId: string, quantity = 1): Promise<Visitor> {
  const token = randomUUID()
  await db.cart.create({ data: { token, items: { create: { variantId, quantity } } } })
  return visitor({ 'lillycho.cart': token })
}

const sessionCookie = (token: string) =>
  encodeURIComponent(
    `${token}.${createHmac('sha256', process.env.BETTER_AUTH_SECRET as string).update(token).digest('base64')}`,
  )

export async function makeUser(role: 'user' | 'admin' | 'owner' = 'user') {
  const id = uid()
  const token = randomBytes(24).toString('hex')
  await db.user.create({
    data: {
      id,
      name: `تست ${role}`,
      email: `${id}@lillycho.test`,
      emailVerified: true,
      role,
      sessions: { create: { id: uid(), token, expiresAt: new Date(Date.now() + 3_600_000) } },
    },
  })
  return { id, email: `${id}@lillycho.test`, visitor: visitor({ 'better-auth.session_token': sessionCookie(token) }) }
}

export async function makeCoupon(maxUses: number | null = 1) {
  const code = `T${RUN}${randomBytes(3).toString('hex')}`.toUpperCase()
  await db.coupon.create({ data: { code, type: 'PERCENT', value: 10, maxUses } })
  return code
}

export async function checkoutForm(extra: Record<string, string> = {}) {
  const method = await db.shippingMethod.findFirstOrThrow({ where: { isActive: true } })
  return formOf({
    customerName: 'خریدار تست',
    customerPhone: testPhone(),
    province: 'تهران',
    city: 'تهران',
    line1: 'خیابان تست، پلاک ۱',
    shippingMethodId: method.id,
    ...extra,
  })
}

export function formOf(values: Record<string, string | File>) {
  const form = new FormData()
  for (const [key, value] of Object.entries(values)) form.set(key, value)
  return form
}

/** The order a buyer was sent to: `/order/LC-XXXXXX?...`. */
export const orderNumberIn = (redirect?: string) => redirect?.match(/\/order\/(LC-[A-Z0-9]+)/)?.[1]

export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)
export const receiptFile = () => new File([new Uint8Array(PNG)], 'receipt.png', { type: 'image/png' })

/** Moves an order into the past, as if nobody had touched it for `hours`. */
export async function ageOrder(orderNumber: string, hours: number) {
  await db.$executeRawUnsafe(
    `update ${T}."order" set "createdAt" = "createdAt" - make_interval(hours => $1) where "orderNumber" = $2`,
    hours,
    orderNumber,
  )
  await db.$executeRawUnsafe(
    `update ${T}."order" set "expiresAt" = "expiresAt" - make_interval(hours => $1) where "orderNumber" = $2`,
    hours,
    orderNumber,
  )
  await db.$executeRawUnsafe(
    `update ${T}.payment set "unverifiedSince" = "unverifiedSince" - make_interval(hours => $1)
     where "orderId" = (select id from ${T}."order" where "orderNumber" = $2)`,
    hours,
    orderNumber,
  )
}

export async function cleanUp() {
  const mine = { startsWith: `t_${RUN}_` }
  await db.order.deleteMany({
    where: { OR: [{ items: { some: { productSlug: mine } } }, { userId: mine }] },
  })
  await db.cart.deleteMany({ where: { items: { some: { variant: { product: { slug: mine } } } } } })
  await db.product.deleteMany({ where: { slug: mine } })
  await db.coupon.deleteMany({ where: { code: { startsWith: `T${RUN}`.toUpperCase() } } })
  await db.order.deleteMany({ where: { customerPhone: { in: phones } } })
  await db.user.deleteMany({
    where: { OR: [{ id: mine }, { email: mine }, { phoneNumber: { in: phones } }] },
  })
  await db.verification.deleteMany({
    where: { identifier: { in: phones.map((phone) => `phone-number-otp-${phone}`) } },
  })
  await db.$disconnect()
}
