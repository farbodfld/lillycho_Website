import { requireAdmin } from '@/lib/auth/dal'
import { db } from '@/lib/db'
import { ShippingForm } from '@/components/admin/StoreForms'

export const dynamic = 'force-dynamic'

export default async function AdminShipping() {
  await requireAdmin()
  const methods = await db.shippingMethod.findMany({ orderBy: { sortOrder: 'asc' } })

  return (
    <section aria-labelledby="shipping-heading">
      <h2 id="shipping-heading" className="font-display text-xl text-cream">
        روش‌های ارسال
      </h2>
      <p className="mt-2 max-w-2xl text-2xs leading-loose text-lilac">
        فقط روش‌های فعال توی صفحه‌ی پرداخت نشون داده می‌شن. هزینه‌ی صفر یعنی ارسال رایگان یا پس‌کرایه —
        توضیحش رو توی «توضیح کوتاه» بنویس.
      </p>

      <ul className="mt-8 space-y-6">
        {methods.map((method) => (
          <li key={method.id} className="border border-lilac/20 p-5">
            <ShippingForm method={method} />
          </li>
        ))}
      </ul>

      <div className="mt-10 border border-gold/30 p-5">
        <h3 className="mb-4 text-sm text-gold">روش جدید</h3>
        <ShippingForm />
      </div>
    </section>
  )
}
