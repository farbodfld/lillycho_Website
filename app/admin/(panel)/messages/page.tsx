import Link from 'next/link'
import type { MessageStatus } from '@prisma/client'
import { cn } from '@/lib/cn'
import { requireAdmin } from '@/lib/auth/dal'
import { db } from '@/lib/db'
import { formatTehran } from '@/lib/format'
import { hrefWith, pageOf } from '@/lib/paging'
import { Pager } from '@/components/admin/Pager'

export const dynamic = 'force-dynamic'

const STATUS: Record<MessageStatus, { labelFa: string; className: string }> = {
  SENT: { labelFa: 'فرستاده شد', className: 'text-ok' },
  NOT_SENT: { labelFa: 'فقط ثبت شد', className: 'text-soft' },
  FAILED: { labelFa: 'نرسید', className: 'text-danger' },
}

export default async function AdminMessages({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requireAdmin()
  const { page, pages, skip, take } = pageOf((await searchParams).page, await db.message.count())
  const messages = await db.message.findMany({
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    skip,
    take,
    include: { order: { select: { orderNumber: true } } },
  })

  return (
    <section aria-labelledby="messages-heading">
      <h2 id="messages-heading" className="font-display text-xl text-strong">
        پیام‌های ارسال‌شده
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-loose text-soft">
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
                  <span className={cn('text-sm', STATUS[message.status].className)}>
                    {STATUS[message.status].labelFa}
                  </span>
                  <span className="ms-auto text-sm text-soft">
                    {formatTehran(message.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}
                  </span>
                </summary>
                <p className="mt-2 text-sm text-soft">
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
      <Pager page={page} pages={pages} hrefFor={(next) => hrefWith('/admin/messages', { page: next })} />
    </section>
  )
}
