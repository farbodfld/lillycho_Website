import Link from 'next/link'
import type { MessageStatus } from '@prisma/client'
import { cn } from '@/lib/cn'
import { requireAdmin } from '@/lib/auth/dal'
import { db } from '@/lib/db'

export const dynamic = 'force-dynamic'

const STATUS: Record<MessageStatus, { labelFa: string; className: string }> = {
  SENT: { labelFa: 'فرستاده شد', className: 'text-ok' },
  NOT_SENT: { labelFa: 'فقط ثبت شد', className: 'text-soft' },
  FAILED: { labelFa: 'نرسید', className: 'text-danger' },
}

/** The server runs in another country, so the time zone has to be named. */
const when = new Intl.DateTimeFormat('fa-IR', {
  timeZone: 'Asia/Tehran',
  dateStyle: 'medium',
  timeStyle: 'short',
})

export default async function AdminMessages() {
  await requireAdmin()
  const messages = await db.message.findMany({
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: { order: { select: { orderNumber: true } } },
  })

  return (
    <section aria-labelledby="messages-heading">
      <h2 id="messages-heading" className="font-display text-xl text-strong">
        پیام‌های ارسال‌شده
      </h2>
      <p className="mt-2 max-w-2xl text-2xs leading-loose text-soft">
        هر پیامی که فروشگاه برای مشتری یا برای خودت نوشته. «فقط ثبت شد» یعنی هنوز راهی برای
        فرستادنش وصل نشده (ایمیل یا پیامک) و کسی این پیام رو نگرفته.
      </p>

      {messages.length === 0 ? (
        <p className="mt-12 border-y border-line py-16 text-center text-sm text-body">
          هنوز پیامی نیست. اولین سفارش که ثبت بشه، پیامش اینجا میاد.
        </p>
      ) : (
        <ul className="mt-8 divide-y divide-line border-y border-line">
          {messages.map((message) => (
            <li key={message.id} className="py-3">
              <details>
                <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <span className="text-strong">{message.subject}</span>
                  <span className={cn('text-2xs', STATUS[message.status].className)}>
                    {STATUS[message.status].labelFa}
                  </span>
                  <span className="ms-auto text-2xs text-soft">
                    {when.format(message.createdAt)}
                  </span>
                </summary>
                <p className="mt-2 text-2xs text-soft">
                  {message.kind.startsWith('owner.') ? 'به مدیر فروشگاه' : 'به مشتری'}
                  {message.recipient && (
                    <>
                      {': '}
                      <span dir="ltr">{message.recipient}</span>
                    </>
                  )}
                </p>
                <p className="mt-3 border-s-2 border-edge ps-4 text-sm leading-loose break-words whitespace-pre-line text-body">
                  {message.body}
                </p>
                {message.order && (
                  <Link
                    href={`/admin/orders/${message.order.orderNumber}`}
                    className="mt-2 inline-flex min-h-11 items-center text-sm text-brand underline underline-offset-4"
                  >
                    دیدن سفارش
                  </Link>
                )}
              </details>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
