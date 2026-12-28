import 'server-only'
import { db } from '@/lib/db'
import { formatToman, toPersianDigits } from '@/lib/format'
import { site } from '@/data/site'
import { orderPath } from '@/lib/order-access'
import { statusLabelFa } from '@/lib/order-status'

/**
 * Order notifications.
 *
 * One function per thing that happens, so callers never assemble a message
 * themselves. The transport is chosen here: Resend when an API key exists,
 * otherwise the console — a missing key must never break checkout, because an
 * order that was taken and paid for is more important than an email about it.
 *
 * SMS is the obvious addition for customers inside Iran, who read texts and not
 * email. It belongs here, beside `sendEmail`, with no caller changing.
 */

export { statusLabelFa }

async function sendEmail(to: string, subject: string, lines: string[]) {
  const key = process.env.RESEND_API_KEY
  const body = lines.join('\n')

  if (!key) {
    console.info(`[notify] (not sent — no RESEND_API_KEY)\n  to: ${to}\n  ${subject}\n${body}`)
    return
  }

  try {
    const { Resend } = await import('resend')
    const resend = new Resend(key)
    await resend.emails.send({
      from: process.env.EMAIL_FROM ?? 'Lillycho <onboarding@resend.dev>',
      to,
      subject,
      // Plain text, right-to-left. A templated HTML email is a later nicety.
      text: body,
    })
  } catch (cause) {
    // Never let a notification failure roll back an order.
    console.error('[notify] send failed', cause)
  }
}

/** The secret link: for a guest, the only way back to their order. */
const orderUrl = (order: { orderNumber: string; accessToken: string }) =>
  `${process.env.BETTER_AUTH_URL ?? site.url}${orderPath(order)}`

export async function notifyOrderPlaced(orderId: string) {
  const order = await db.order.findUnique({ where: { id: orderId }, include: { items: true } })
  if (!order?.customerEmail) return

  await sendEmail(order.customerEmail, `سفارش ${order.orderNumber} ثبت شد — ${site.nameFa}`, [
    `سلام ${order.customerName}،`,
    '',
    `سفارشت با شماره ${order.orderNumber} ثبت شد.`,
    '',
    ...order.items.map(
      (item) =>
        `• ${item.productNameFa} × ${toPersianDigits(item.quantity)} — ${formatToman(item.lineTotalToman)}`,
    ),
    '',
    `جمع کل: ${formatToman(order.totalToman)}`,
    '',
    'به‌محض تأیید پرداخت، آماده‌سازی شروع می‌شه و خبرت می‌کنیم.',
    '',
    'صفحه‌ی سفارشت (این لینک رو به کسی نده):',
    orderUrl(order),
    '',
    site.lockup,
  ])
}

export async function notifyOrderStatus(orderId: string) {
  const order = await db.order.findUnique({ where: { id: orderId } })
  if (!order?.customerEmail) return

  const extra: string[] = []
  if (order.status === 'SHIPPED' && order.trackingCode) {
    extra.push('', `کد رهگیری: ${order.trackingCode}`)
  }

  if (order.expiredAt) {
    extra.push('', 'چون پرداخت تا مهلتش انجام نشد، سفارش خودبه‌خود لغو شد. هر وقت خواستی دوباره ثبتش کن.')
  }

  await sendEmail(
    order.customerEmail,
    `سفارش ${order.orderNumber} — ${statusLabelFa(order.status)}`,
    [
      `سلام ${order.customerName}،`,
      '',
      `وضعیت سفارش ${order.orderNumber} حالا «${statusLabelFa(order.status)}» است.`,
      ...extra,
      '',
      orderUrl(order),
      '',
      site.lockup,
    ],
  )
}

/**
 * «خبرم کن» — tells everyone waiting that a variant is back. Someone who left a
 * phone number stays on the list: nothing can reach them until there is SMS.
 */
export async function notifyRestock(variantId: string) {
  const alerts = await db.stockAlert.findMany({
    where: { variantId, notifiedAt: null, contact: { contains: '@' } },
    include: { variant: { include: { product: true } } },
  })

  for (const alert of alerts) {
    await sendEmail(alert.contact, `${alert.variant.product.nameFa} دوباره موجود شد`, [
      `${alert.variant.product.nameFa} دوباره موجود شد 💜`,
      '',
      `${process.env.BETTER_AUTH_URL ?? site.url}/product/${alert.variant.product.slug}`,
      '',
      site.lockup,
    ])
    await db.stockAlert.update({ where: { id: alert.id }, data: { notifiedAt: new Date() } })
  }
}
