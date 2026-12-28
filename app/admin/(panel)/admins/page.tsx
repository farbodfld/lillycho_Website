import { requireAdmin } from '@/lib/auth/dal'
import { db } from '@/lib/db'
import { toPersianDigits } from '@/lib/format'
import { ChangeOwnPasswordForm, CreateAdminForm, StaffRowActions } from '@/components/admin/StaffForms'

export const dynamic = 'force-dynamic'

const ROLE_FA: Record<string, string> = { owner: 'مدیر اصلی', admin: 'مدیر' }

export default async function AdminStaff() {
  const me = await requireAdmin()
  const isOwner = me.role === 'owner'

  const staff = isOwner
    ? await db.user.findMany({
        where: { role: { in: ['owner', 'admin'] } },
        orderBy: { createdAt: 'asc' },
        select: { id: true, name: true, username: true, role: true, createdAt: true },
      })
    : []

  return (
    <div className="space-y-14">
      <section aria-labelledby="me-heading">
        <h2 id="me-heading" className="font-display text-xl text-cream">
          رمز من
        </h2>
        <p className="mt-2 mb-6 text-sm text-mauve">
          وارد شده با <span dir="ltr" className="text-cream">{me.username}</span> ·{' '}
          {ROLE_FA[me.role] ?? me.role}
        </p>
        <ChangeOwnPasswordForm />
      </section>

      {isOwner ? (
        <>
          <section aria-labelledby="staff-heading">
            <h2 id="staff-heading" className="font-display text-xl text-cream">
              مدیرها
            </h2>
            <p className="mt-2 max-w-2xl text-2xs leading-loose text-lilac">
              هر مدیر با نام کاربری و رمز خودش از <span dir="ltr">/admin/login</span> وارد می‌شه.
              «مدیر» همه‌ی بخش‌های فروشگاه رو می‌بینه؛ فقط «مدیر اصلی» می‌تونه مدیر اضافه، حذف یا رمزشون رو عوض کنه.
            </p>

            <ul className="mt-6 space-y-3">
              {staff.map((member) => (
                <li key={member.id} className="border border-lilac/20 p-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <p className="text-base text-cream">
                      {member.name}{' '}
                      <span dir="ltr" className="text-2xs text-lilac">
                        {member.username}
                      </span>
                    </p>
                    <p className="text-2xs text-mauve">
                      {ROLE_FA[member.role ?? ''] ?? member.role} · از{' '}
                      {toPersianDigits(member.createdAt.toLocaleDateString('fa-IR'))}
                    </p>
                  </div>
                  {member.id === me.id ? (
                    <p className="mt-2 text-2xs text-lilac">این حساب خودته.</p>
                  ) : (
                    <StaffRowActions userId={member.id} username={member.username ?? ''} />
                  )}
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="new-staff-heading" className="border border-gold/30 p-5">
            <h2 id="new-staff-heading" className="mb-5 font-display text-lg text-gold">
              افزودن مدیر
            </h2>
            <CreateAdminForm />
          </section>
        </>
      ) : (
        <p className="text-sm text-mauve">
          اضافه کردن یا حذف مدیرها فقط از حساب مدیر اصلی ممکنه.
        </p>
      )}
    </div>
  )
}
