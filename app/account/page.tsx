import { requireUser } from '@/lib/auth/dal'
import { db } from '@/lib/db'
import { ProfileForm } from '@/components/account/AccountForms'

export const dynamic = 'force-dynamic'

export default async function AccountPage() {
  const sessionUser = await requireUser()
  // Read from the database, not the session: the session cookie caches the user
  // for a few minutes, and someone who just saved their phone should see it.
  const user = await db.user.findUniqueOrThrow({ where: { id: sessionUser.id } })

  return (
    <div className="space-y-12">
      <section aria-labelledby="profile-heading">
        <h2 id="profile-heading" className="font-display text-xl text-cream">
          پروفایل
        </h2>
        <p className="mt-2 mb-6 text-sm text-mauve">
          ایمیل: <span dir="ltr">{user.email}</span>
        </p>
        {!user.phone && (
          <p className="mb-6 max-w-md border-s-2 border-gold ps-4 text-sm leading-loose text-mauve">
            شماره موبایلت رو اضافه کن تا برای هماهنگی ارسال راحت پیدات کنیم.
          </p>
        )}
        <ProfileForm name={user.name ?? ''} phone={user.phone ?? ''} />
      </section>

    </div>
  )
}
