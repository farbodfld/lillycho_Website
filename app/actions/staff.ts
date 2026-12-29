'use server'

import { after } from 'next/server'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth'
import { audit } from '@/lib/audit'
import { requireAdmin, requireOwner } from '@/lib/auth/dal'
import { currentShopper } from '@/lib/cart'
import { notifyOwnerPasswordReset } from '@/lib/notify'
import { allow } from '@/lib/rate-limit'
import { recoveryCodeMatches, setupCodeMatches } from '@/lib/setup-code'
import {
  countStaff,
  createStaff,
  MIN_PASSWORD_LENGTH,
  normalizeUsername,
  revokeSessions,
  setStaffPassword,
  StaffError,
  verifyStaffPassword,
} from '@/lib/staff'

/**
 * Staff accounts.
 *
 * Every action authorizes itself: the one-time setup checks that no staff
 * exists yet (and the setup code), everything else requires an owner, except
 * changing your own password, which any staff member may do, and recovering an
 * owner's, which needs the recovery code instead of a session.
 */

export interface StaffState {
  error?: string
  ok?: string
}

const field = (formData: FormData, name: string) => {
  const value = formData.get(name)
  return typeof value === 'string' ? value : ''
}

const password = z.string().min(MIN_PASSWORD_LENGTH, `رمز باید حداقل ${MIN_PASSWORD_LENGTH} کاراکتر باشه.`).max(128)

const NewStaffInput = z
  .object({
    name: z.string().trim().min(2, 'اسم رو بنویس.').max(80),
    username: z.string().trim().min(3, 'نام کاربری حداقل ۳ حرفه.').max(30),
    password,
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: 'رمز و تکرارش یکی نیستن.' })

const SETUP_CLAIM = 'staff.setup_claimed'

/**
 * First visit to the panel on a fresh database: create the owner.
 *
 * Open only while no staff account exists. On a deployed site that window is
 * reachable by anyone who finds /admin first, so it also asks for the setup
 * code from the server's environment (`ADMIN_SETUP_CODE`); in production it is
 * refused outright if that code is not configured.
 */
export async function setupOwnerAction(_prev: StaffState, formData: FormData): Promise<StaffState> {
  if ((await countStaff()) > 0) return { error: 'حساب مدیر قبلاً ساخته شده. وارد شو.' }

  if (!setupCodeMatches(field(formData, 'setupCode'))) {
    return {
      error: process.env.ADMIN_SETUP_CODE
        ? 'کد راه‌اندازی درست نیست.'
        : 'کد راه‌اندازی (ADMIN_SETUP_CODE) روی سرور تنظیم نشده.',
    }
  }

  const parsed = NewStaffInput.safeParse({
    name: field(formData, 'name'),
    username: field(formData, 'username'),
    password: field(formData, 'password'),
    confirm: field(formData, 'confirm'),
  })
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'ورودی نامعتبره.' }

  // Two people submitting the setup at the same moment must not both become
  // owner. The claim is a unique row: the second insert fails.
  try {
    await db.setting.create({ data: { key: SETUP_CLAIM, value: { at: new Date().toISOString() } } })
  } catch {
    return { error: 'راه‌اندازی همین الان انجام شد. وارد شو.' }
  }

  try {
    const id = await createStaff({ ...parsed.data, role: 'owner' })
    await audit({ id, name: parsed.data.name }, 'staff.create', id, { role: 'owner', setup: true })
  } catch (cause) {
    await db.setting.delete({ where: { key: SETUP_CLAIM } }).catch(() => {})
    if (cause instanceof StaffError) return { error: cause.message }
    console.error('[staff] setup failed', cause)
    return { error: 'ساخت حساب انجام نشد.' }
  }

  // Sign straight in; nextCookies() sets the session cookie from here.
  await auth.api.signInUsername({
    body: { username: parsed.data.username.trim().toLowerCase(), password: parsed.data.password },
    headers: await headers(),
  })
  redirect('/admin')
}

export async function createAdminAction(_prev: StaffState, formData: FormData): Promise<StaffState> {
  const owner = await requireOwner()

  const parsed = NewStaffInput.safeParse({
    name: field(formData, 'name'),
    username: field(formData, 'username'),
    password: field(formData, 'password'),
    confirm: field(formData, 'confirm'),
  })
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'ورودی نامعتبره.' }
  const role = field(formData, 'role') === 'owner' ? 'owner' : 'admin'

  try {
    const id = await createStaff({ ...parsed.data, role })
    await audit(owner, 'staff.create', id, { username: parsed.data.username.trim().toLowerCase(), role })
  } catch (cause) {
    if (cause instanceof StaffError) return { error: cause.message }
    console.error('[staff] create failed', cause)
    return { error: 'ساخت حساب انجام نشد.' }
  }

  revalidatePath('/admin/admins')
  return { ok: `حساب ${parsed.data.username.trim().toLowerCase()} ساخته شد.` }
}

const ResetInput = z
  .object({ userId: z.string().min(1), password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: 'رمز و تکرارش یکی نیستن.' })

/** An owner sets someone else's password. Their sessions end immediately. */
export async function resetAdminPasswordAction(
  _prev: StaffState,
  formData: FormData,
): Promise<StaffState> {
  const owner = await requireOwner()

  const parsed = ResetInput.safeParse({
    userId: field(formData, 'userId'),
    password: field(formData, 'password'),
    confirm: field(formData, 'confirm'),
  })
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'ورودی نامعتبره.' }
  if (parsed.data.userId === owner.id) return { error: 'رمز خودت رو از بخش «رمز من» عوض کن.' }

  const target = await db.user.findFirst({
    where: { id: parsed.data.userId, role: { in: ['owner', 'admin'] } },
  })
  if (!target) return { error: 'این مدیر پیدا نشد.' }

  try {
    await setStaffPassword(target.id, parsed.data.password)
    await revokeSessions(target.id)
    await audit(owner, 'staff.password', target.id, { username: target.username })
  } catch (cause) {
    if (cause instanceof StaffError) return { error: cause.message }
    throw cause
  }

  revalidatePath('/admin/admins')
  return { ok: 'رمز عوض شد و حسابش از همه‌جا خارج شد.' }
}

/** Removes a staff account. Never yourself, so an owner always remains. */
export async function removeAdminAction(_prev: StaffState, formData: FormData): Promise<StaffState> {
  const owner = await requireOwner()
  const userId = field(formData, 'userId')
  if (userId === owner.id) return { error: 'نمی‌تونی حساب خودت رو حذف کنی.' }

  const target = await db.user.findFirst({ where: { id: userId, role: { in: ['owner', 'admin'] } } })
  if (!target) return { error: 'این مدیر پیدا نشد.' }

  // Sessions and the password row go with the user (cascade). Payments they
  // reviewed and grants they issued keep their history with the name unset.
  await db.user.delete({ where: { id: target.id } })
  await audit(owner, 'staff.remove', target.id, {
    username: target.username,
    name: target.name,
    role: target.role,
  })

  revalidatePath('/admin/admins')
  return { ok: 'حذف شد.' }
}

const OwnPasswordInput = z
  .object({ current: z.string().min(1, 'رمز فعلی رو بنویس.'), password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: 'رمز و تکرارش یکی نیستن.' })

/** Any staff member, their own password. Other devices are signed out. */
export async function changeOwnPasswordAction(
  _prev: StaffState,
  formData: FormData,
): Promise<StaffState> {
  const me = await requireAdmin()

  const parsed = OwnPasswordInput.safeParse({
    current: field(formData, 'current'),
    password: field(formData, 'password'),
    confirm: field(formData, 'confirm'),
  })
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'ورودی نامعتبره.' }

  if (!(await verifyStaffPassword(me.id, parsed.data.current))) {
    return { error: 'رمز فعلی درست نیست.' }
  }

  await setStaffPassword(me.id, parsed.data.password)
  await revokeSessions(me.id, me.sessionToken)
  await audit(me, 'staff.password', me.id)
  return { ok: 'رمزت عوض شد. بقیه‌ی دستگاه‌ها خارج شدن.' }
}

const RecoverInput = z
  .object({ username: z.string().trim().min(1, 'نام کاربری رو بنویس.').max(60), code: z.string().trim().min(1, 'کد بازیابی رو بنویس.').max(200), password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: 'رمز و تکرارش یکی نیستن.' })

/** The same for a wrong code, an unknown name and a plain admin, so it tells nobody which. */
const NOT_RECOVERED = 'نام کاربری یا کد بازیابی درست نیست.'

/** An owner who forgot the password sets a new one with the recovery code. */
export async function recoverOwnerPasswordAction(_prev: StaffState, formData: FormData): Promise<StaffState> {
  const parsed = RecoverInput.safeParse({
    username: field(formData, 'username'),
    code: field(formData, 'code'),
    password: field(formData, 'password'),
    confirm: field(formData, 'confirm'),
  })
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'ورودی نامعتبره.' }
  const username = normalizeUsername(parsed.data.username)

  // Counted by the name that was typed, whether or not there is such an account.
  const allowed = await allow({
    'recover.username': username,
    'recover.username.day': username,
    'recover.ip': (await currentShopper()).ip,
  })
  if (!allowed) return { error: 'تعداد تلاش‌ها زیاد شد. چند ساعت دیگه دوباره امتحان کن.' }

  // Both are always looked up, so the time it takes tells nothing either.
  const [codeIsRight, owner] = await Promise.all([
    recoveryCodeMatches(username, parsed.data.code),
    db.user.findFirst({ where: { username, role: 'owner' }, select: { id: true, name: true } }),
  ])
  if (!codeIsRight || !owner) return { error: NOT_RECOVERED }

  await setStaffPassword(owner.id, parsed.data.password)
  await revokeSessions(owner.id)
  await audit(owner, 'staff.password.recover', owner.id, { username })
  after(() => notifyOwnerPasswordReset(username))
  redirect('/admin/login?recovered=1')
}
