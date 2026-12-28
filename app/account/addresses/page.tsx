import { requireUser } from '@/lib/auth/dal'
import { db } from '@/lib/db'
import { AddressCard, NewAddress } from '@/components/account/AccountForms'

export const dynamic = 'force-dynamic'

export default async function AccountAddresses() {
  const user = await requireUser()
  const addresses = await db.address.findMany({
    where: { userId: user.id },
    orderBy: [{ isDefault: 'desc' }, { updatedAt: 'desc' }],
  })

  return (
    <section aria-labelledby="addresses-heading">
      <h2 id="addresses-heading" className="font-display text-xl text-cream">
        آدرس‌ها
      </h2>
      <p className="mt-2 text-sm text-mauve">
        آدرس پیش‌فرض موقع ثبت سفارش خودش پر می‌شه. هر آدرسی که موقع خرید بنویسی هم اینجا ذخیره می‌شه.
      </p>

      {addresses.length === 0 ? (
        <p className="mt-8 text-sm text-lilac">هنوز آدرسی ذخیره نکردی.</p>
      ) : (
        <ul className="mt-8 grid gap-4 md:grid-cols-2">
          {addresses.map((address) => (
            <li key={address.id}>
              <AddressCard address={address} />
            </li>
          ))}
        </ul>
      )}

      <div className="mt-8">
        <NewAddress defaults={{ fullName: user.name ?? '', phone: user.phone ?? '' }} />
      </div>
    </section>
  )
}
