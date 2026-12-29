import Link from 'next/link'
import type { CustomOrderStatus } from '@prisma/client'
import { requireAdmin } from '@/lib/auth/dal'
import { db } from '@/lib/db'
import { hrefWith, pageOf } from '@/lib/paging'
import { Pager } from '@/components/admin/Pager'
import { toPersianDigits } from '@/lib/format'
import { CustomOrderForm } from '@/components/admin/StoreForms'
import { cn } from '@/lib/cn'

export const dynamic = 'force-dynamic'

const FILTERS = [
  { value: 'open', labelFa: 'باز' },
  { value: 'NEW', labelFa: 'جدید' },
  { value: 'QUOTED', labelFa: 'قیمت داده شد' },
  { value: 'ACCEPTED', labelFa: 'قبول شد' },
  { value: 'CONVERTED', labelFa: 'تبدیل به سفارش' },
  { value: 'REJECTED', labelFa: 'رد شد' },
  { value: 'all', labelFa: 'همه' },
] as const

const OPEN: CustomOrderStatus[] = ['NEW', 'QUOTED', 'ACCEPTED']

/** WhatsApp wants the number in international form without the leading zero. */
const whatsappUrl = (phone: string) => `https://wa.me/98${phone.replace(/^0/, '')}`

export default async function AdminCustomOrders({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; page?: string }>
}) {
  await requireAdmin()
  const { status: requested, page: asked } = await searchParams
  // An unknown value in the URL would otherwise reach Prisma as an invalid enum.
  const status = FILTERS.some((f) => f.value === requested) ? requested! : 'open'

  const where =
    status === 'all'
      ? undefined
      : status === 'open'
        ? { status: { in: OPEN } }
        : { status: status as CustomOrderStatus }

  const { page, pages, skip, take } = pageOf(asked, await db.customOrderRequest.count({ where }))
  const requests = await db.customOrderRequest.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    skip,
    take,
  })

  return (
    <section aria-labelledby="custom-heading">
      <h2 id="custom-heading" className="font-display text-xl text-strong">
        سفارش‌های اختصاصی
      </h2>

      <nav aria-label="فیلتر وضعیت" className="mt-5 flex flex-wrap gap-1">
        {FILTERS.map((filter) => {
          const current = status === filter.value
          return (
            <Link
              key={filter.value}
              href={`/admin/custom-orders?status=${filter.value}`}
              aria-current={current ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-11 min-w-11 items-center rounded-full border px-3 text-sm transition-colors',
                current ? 'border-brand text-brand' : 'border-line text-body hover:text-strong',
              )}
            >
              {filter.labelFa}
            </Link>
          )
        })}
      </nav>

      {requests.length === 0 ? (
        <p className="mt-12 border-y border-line py-16 text-center text-sm text-body">
          درخواستی با این وضعیت نیست.
        </p>
      ) : (
        <ul className="mt-8 space-y-6">
          {requests.map((request) => {
            const details = [
              ['مناسبت', request.occasion],
              ['محصول', request.productType],
              ['نوع شکلات', request.chocolateTypes.join('، ')],
              ['مغزی', request.fillings],
              ['طعم کریستال', request.crystalFlavours],
              ['تعداد', request.quantity],
              ['بسته‌بندی', request.packaging],
              ['متن کارت', request.cardMessage],
              ['تاریخ تحویل', request.deliveryDateFa],
              ['شهر', request.city],
              ['ارسال', request.shippingMethod],
              ['بودجه', request.budget],
              ['توضیح', request.referenceNote],
            ].filter(([, value]) => value) as [string, string][]

            return (
              <li key={request.id} className="rounded-2xl border border-line p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <h3 className="text-base text-strong">
                    {request.name}{' '}
                    <span dir="ltr" className="text-sm text-soft">
                      CO-{request.id.slice(-6).toUpperCase()}
                    </span>
                  </h3>
                  <p className="text-sm text-soft">
                    {toPersianDigits(request.createdAt.toLocaleDateString('fa-IR'))}
                  </p>
                </div>

                <p className="mt-2 flex flex-wrap gap-4 text-sm">
                  <a href={`tel:${request.phone}`} dir="ltr" className="inline-flex min-h-11 min-w-11 items-center text-brand underline underline-offset-4">
                    {request.phone}
                  </a>
                  <a
                    href={whatsappUrl(request.phone)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 min-w-11 items-center text-body underline underline-offset-4 hover:text-strong"
                  >
                    واتساپ
                  </a>
                  {request.instagram && (
                    <span dir="ltr" className="inline-flex min-h-11 min-w-11 items-center text-body">
                      @{request.instagram.replace(/^@/, '')}
                    </span>
                  )}
                </p>

                <dl className="mt-4 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
                  {details.map(([label, value]) => (
                    <div key={label} className="flex gap-3">
                      <dt className="shrink-0 text-soft">{label}:</dt>
                      <dd className="text-body">{value}</dd>
                    </div>
                  ))}
                </dl>

                <CustomOrderForm
                  request={{
                    id: request.id,
                    status: request.status,
                    quoteToman: request.quoteToman,
                    adminNote: request.adminNote,
                  }}
                />
              </li>
            )
          })}
        </ul>
      )}
      <Pager page={page} pages={pages} hrefFor={(next) => hrefWith('/admin/custom-orders', { status, page: next })} />
    </section>
  )
}
