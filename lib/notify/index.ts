import 'server-only'
import type { MessageStatus } from '@prisma/client'
import { site } from '@/data/site'
import { isPlaceholderEmail } from '@/lib/account-email'
import { db } from '@/lib/db'
import { formatTehran, formatToman, toPersianDigits } from '@/lib/format'
import { orderPath } from '@/lib/order-access'
import { statusLabelFa } from '@/lib/order-status'
import { isGateway } from '@/lib/payment'
import { getOwnerPhones } from '@/lib/settings'

/**
 * Messages to customers and to the shop's owner.
 *
 * One function per thing that happens, so callers never write a message
 * themselves. Every message is written down and shown in the admin panel under
 * «پیام‌های ارسال‌شده», whether or not anything could deliver it.
 *
 * Email goes through Resend when there is a key. Nothing can reach a phone yet:
 * SMS belongs here, beside `email`, with no caller changing.
 *
 * None of these throw. An order that was taken and paid for matters more than a
 * message about it, so callers run them after the response and a failure is
 * logged, never passed on.
 */

interface Outgoing {
  kind: string
  /** An email address or a phone number; null when nobody has set one. */
  to: string | null
  subject: string
  lines: string[]
  orderId?: string
}

async function email(to: string, subject: string, text: string): Promise<MessageStatus> {
  const key = process.env.RESEND_API_KEY
  if (!key || isPlaceholderEmail(to)) return 'NOT_SENT'
  try {
    const { Resend } = await import('resend')
    const { error } = await new Resend(key).emails.send({
      from: process.env.EMAIL_FROM ?? 'Lillycho <onboarding@resend.dev>',
      to,
      subject,
      text,
    })
    if (error) throw new Error(error.message)
    return 'SENT'
  } catch (cause) {
    console.error('[notify] send failed', cause)
    return 'FAILED'
  }
}

async function send({ kind, to, subject, lines, orderId }: Outgoing): Promise<MessageStatus> {
  const body = [...lines, '', site.lockup].join('\n')
  const status = to?.includes('@') ? await email(to, subject, body) : 'NOT_SENT'
  // Hosted logs are read by more people than the panel, so names, numbers and
  // secret links are printed on a developer's machine only.
  console.info(
    process.env.NODE_ENV === 'development'
      ? `[notify] ${kind} ${status}\n  to: ${to}\n  ${subject}\n${body}`
      : `[notify] ${kind} ${status}`,
  )
  await db.message.create({ data: { kind, recipient: to, subject, body, status, orderId } })
  return status
}

/** Runs one notification to the end and keeps its failure to itself. */
async function quietly(task: () => Promise<unknown>) {
  try {
    await task()
  } catch (cause) {
    console.error('[notify] failed', cause)
  }
}

const base = () => process.env.BETTER_AUTH_URL ?? site.url
/** The secret link: for a guest, the only way back to their order. */
const orderUrl = (order: { orderNumber: string; accessToken: string }) =>
  `${base()}${orderPath(order)}`
const panelUrl = (order: { orderNumber: string }) => `${base()}/admin/orders/${order.orderNumber}`

/** To the owner's email and phone numbers. Nowhere set: it is still written down. */
async function sendToOwner(message: Omit<Outgoing, 'to'>) {
  const addresses = [process.env.OWNER_EMAIL, ...(await getOwnerPhones())].filter(Boolean) as string[]
  for (const to of addresses.length ? addresses : [null]) await send({ ...message, to })
}
const customerAddress = (order: { customerEmail: string | null; customerPhone: string }) =>
  order.customerEmail ?? order.customerPhone

const readOrder = (id: string) =>
  db.order.findUnique({ where: { id }, include: { items: true, payments: true } })
type OrderRow = NonNullable<Awaited<ReturnType<typeof readOrder>>>

const itemLines = (order: OrderRow) => [
  ...order.items.map(
    (item) =>
      `• ${item.productNameFa} × ${toPersianDigits(item.quantity)} — ${formatToman(item.lineTotalToman)}`,
  ),
  ...(order.giftNoteFa
    ? ['', `کارت هدیه${order.giftCardToman ? ` (${formatToman(order.giftCardToman)})` : ''}:`, order.giftNoteFa]
    : []),
  '',
  `جمع کل: ${formatToman(order.totalToman)}`,
]

const tellOwnerAboutOrder = (order: OrderRow, paid: boolean) =>
  sendToOwner({
    kind: 'owner.order',
    orderId: order.id,
    subject: `سفارش جدید ${order.orderNumber}${paid ? ' — پرداخت شده' : ''}`,
    lines: [
      paid
        ? 'یه سفارش جدید ثبت و آنلاین پرداخت شد:'
        : 'یه سفارش جدید ثبت شد و منتظر کارت به کارته:',
      '',
      ...itemLines(order),
      '',
      `مشتری: ${order.customerName} — ${order.customerPhone}`,
      panelUrl(order),
    ],
  })

export const notifyOrderPlaced = (orderId: string) =>
  quietly(async () => {
    const order = await readOrder(orderId)
    if (!order) return
    await send({
      kind: 'order.placed',
      to: customerAddress(order),
      orderId,
      subject: `سفارش ${order.orderNumber} ثبت شد — ${site.nameFa}`,
      lines: [
        `سلام ${order.customerName}،`,
        '',
        `سفارشت با شماره ${order.orderNumber} ثبت شد.`,
        '',
        ...itemLines(order),
        '',
        'به‌محض تأیید پرداخت، آماده‌سازی شروع می‌شه و خبرت می‌کنیم.',
        '',
        'صفحه‌ی سفارشت (این لینک رو به کسی نده):',
        orderUrl(order),
      ],
    })
    // An order sent to the gateway may still be abandoned there; the owner hears
    // about it when it is paid.
    if (!order.payments.some((payment) => isGateway(payment.provider))) {
      await tellOwnerAboutOrder(order, false)
    }
  })

export const notifyOrderStatus = (orderId: string) =>
  quietly(async () => {
    const order = await readOrder(orderId)
    if (!order) return

    const label = statusLabelFa(order.status)
    const says: Partial<Record<typeof order.status, string[]>> = {
      PAID: [
        `پرداخت سفارش ${order.orderNumber} تأیید شد 💜`,
        `مبلغ: ${formatToman(order.totalToman)}`,
        'آماده‌سازی رو شروع می‌کنیم و موقع ارسال خبرت می‌کنیم.',
      ],
      SHIPPED: [
        `سفارش ${order.orderNumber} ارسال شد.`,
        ...(order.trackingCode ? [`کد رهگیری: ${order.trackingCode}`] : []),
      ],
    }
    await send({
      kind: `order.${order.status.toLowerCase()}`,
      to: customerAddress(order),
      orderId,
      subject: `سفارش ${order.orderNumber} — ${label}`,
      lines: [
        `سلام ${order.customerName}،`,
        '',
        ...(says[order.status] ?? [`وضعیت سفارش ${order.orderNumber} حالا «${label}» است.`]),
        ...(order.expiredAt
          ? ['', 'چون پرداخت تا مهلتش انجام نشد، سفارش خودبه‌خود لغو شد. هر وقت خواستی دوباره ثبتش کن.']
          : []),
        '',
        orderUrl(order),
      ],
    })
    const paidOnline = order.payments.some(
      (payment) => isGateway(payment.provider) && payment.status === 'APPROVED',
    )
    if (order.status === 'PAID' && paidOnline) await tellOwnerAboutOrder(order, true)
  })

/** A bank transfer receipt is waiting for a person to look at it. */
export const notifyReceipt = (orderId: string) =>
  quietly(async () => {
    const order = await readOrder(orderId)
    if (!order) return
    await sendToOwner({
      kind: 'owner.receipt',
      orderId,
      subject: `رسید جدید برای سفارش ${order.orderNumber}`,
      lines: [
        `${order.customerName} رسید پرداخت ${formatToman(order.totalToman)} رو فرستاد.`,
        'رسید رو ببین و تأیید یا رد کن:',
        panelUrl(order),
      ],
    })
  })

/**
 * «خبرم کن» — for everyone waiting on a variant that is back. Only somebody who
 * was really reached is taken off the list; the rest are still owed a message.
 */
export const notifyRestock = (variantId: string) =>
  quietly(async () => {
    const alerts = await db.stockAlert.findMany({
      where: { variantId, notifiedAt: null },
      include: { variant: { include: { product: true } } },
    })
    for (const alert of alerts) {
      const { product } = alert.variant
      const status = await send({
        kind: 'restock',
        to: alert.contact,
        subject: `${product.nameFa} دوباره موجود شد`,
        lines: [`${product.nameFa} دوباره موجود شد 💜`, '', `${base()}/product/${product.slug}`],
      })
      if (status === 'SENT') {
        await db.stockAlert.update({ where: { id: alert.id }, data: { notifiedAt: new Date() } })
      }
    }
  })

/** Somebody used the recovery code. If it was not the owner, they have to know. */
export const notifyOwnerPasswordReset = (username: string) =>
  quietly(() =>
    sendToOwner({
      kind: 'owner.password',
      subject: 'رمز مدیر اصلی با کد بازیابی عوض شد',
      lines: [
        `رمز حساب ${username} با کد بازیابی عوض شد و این حساب از همه‌ی دستگاه‌ها خارج شد.`,
        `زمان: ${formatTehran(new Date(), { dateStyle: 'medium', timeStyle: 'short' })}`,
        '',
        'اگه کار خودت نبود، همین الان کد بازیابی رو روی سرور عوض کن و رمز تازه بذار.',
      ],
    }),
  )
