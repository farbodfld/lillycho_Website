import { requireAdmin } from '@/lib/auth/dal'
import { db } from '@/lib/db'
import { toPersianDigits } from '@/lib/format'
import { CouponForm, DeleteCouponButton } from '@/components/admin/StoreForms'

export const dynamic = 'force-dynamic'

/** A date input wants yyyy-mm-dd. */
const toDateInput = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null)

export default async function AdminCoupons() {
  await requireAdmin()
  const coupons = await db.coupon.findMany({ orderBy: { createdAt: 'desc' } })

  return (
    <section aria-labelledby="coupons-heading">
      <h2 id="coupons-heading" className="font-display text-xl text-strong">
        کدهای تخفیف
      </h2>
      <p className="mt-2 max-w-2xl text-2xs leading-loose text-soft">
        کد موقع پرداخت دوباره روی سرور بررسی می‌شه — تاریخ، سقف استفاده و حداقل مبلغ همون لحظه
        چک می‌شن، پس یک کد یک‌بارمصرف دو بار خرج نمی‌شه.
      </p>

      <div className="mt-8 rounded-2xl border border-edge p-5">
        <h3 className="mb-4 text-sm text-brand">کد جدید</h3>
        <CouponForm />
      </div>

      {coupons.length === 0 ? (
        <p className="mt-10 text-sm text-body">هنوز کدی ساخته نشده.</p>
      ) : (
        <ul className="mt-10 space-y-6">
          {coupons.map((coupon) => (
            <li key={coupon.id} className="rounded-2xl border border-line p-5">
              <p className="mb-4 text-2xs text-soft">
                <span dir="ltr" className="text-strong">{coupon.code}</span> · استفاده‌شده{' '}
                {toPersianDigits(coupon.usedCount)}
                {coupon.maxUses !== null && ` از ${toPersianDigits(coupon.maxUses)}`}
              </p>
              <CouponForm
                coupon={{
                  id: coupon.id,
                  code: coupon.code,
                  type: coupon.type,
                  value: coupon.value,
                  minSubtotalToman: coupon.minSubtotalToman,
                  maxUses: coupon.maxUses,
                  startsAt: toDateInput(coupon.startsAt),
                  endsAt: toDateInput(coupon.endsAt),
                  isActive: coupon.isActive,
                }}
              />
              <div className="mt-2">
                <DeleteCouponButton id={coupon.id} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
