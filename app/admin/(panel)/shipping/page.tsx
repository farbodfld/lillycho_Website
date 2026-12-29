import { requireAdmin } from '@/lib/auth/dal'
import { db } from '@/lib/db'
import { ShippingForm } from '@/components/admin/StoreForms'

export const dynamic = 'force-dynamic'

export default async function AdminShipping() {
  await requireAdmin()
  const methods = await db.shippingMethod.findMany({ orderBy: { sortOrder: 'asc' } })

  return (
    <section aria-labelledby="shipping-heading">
      <h2 id="shipping-heading" className="font-display text-xl text-strong">
        روش‌های ارسال
      </h2>
      <p className="mt-2 max-w-2xl text-2xs leading-loose text-soft">
        فقط روش‌های فعال توی صفحه‌ی پرداخت نشون داده می‌شن. هزینه‌ی صفر یعنی ارسال رایگان یا پس‌کرایه —
        توضیحش رو توی «توضیح کوتاه» بنویس.
      </p>

      <ul className="mt-8 space-y-6">
        {methods.map((method) => (
          <li key={method.id} className="rounded-2xl border border-line p-5">
            <ShippingForm method={method} />
          </li>
        ))}
      </ul>

      <div className="mt-10 rounded-2xl border border-edge p-5">
        <h3 className="mb-4 text-sm text-brand">روش جدید</h3>
        <ShippingForm />
      </div>
    </section>
  )
}
