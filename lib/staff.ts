import 'server-only'
import { randomBytes } from 'node:crypto'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth'

/**
 * Staff accounts: the owner(s) and the admins they create.
 *
 * Staff are users with a username and a password, and a role of "owner" or
 * "admin". They are written here and nowhere else — there is no sign-up
 * endpoint for them — and passwords are hashed with Better Auth's own hasher so
 * its `/sign-in/username` endpoint can verify them.
 *
 * Only an owner can create, reset or remove staff. Plain admins run the shop
 * but cannot touch who else can.
 */

export const STAFF_ROLES = ['owner', 'admin'] as const
export type StaffRole = (typeof STAFF_ROLES)[number]

export const isStaffRole = (role: string | null | undefined): role is StaffRole =>
  role === 'owner' || role === 'admin'

/** Lower-case latin letters, digits, underscore and dot — the username plugin's rule. */
export const USERNAME_PATTERN = /^[a-z0-9_.]{3,30}$/
export const MIN_PASSWORD_LENGTH = 10

export const normalizeUsername = (value: string) => value.trim().toLowerCase()

/**
 * Better Auth requires an email on every user. Staff do not sign in with one,
 * so they get an address on the reserved `.invalid` domain: it can never be
 * delivered to, and it can never collide with a real Google account, so a
 * customer's Google sign-in can never be linked onto a staff account.
 */
const staffEmail = (username: string) => `${username}@staff.lillycho.invalid`

export class StaffError extends Error {}

export async function countStaff() {
  return db.user.count({ where: { role: { in: [...STAFF_ROLES] } } })
}

export async function createStaff(input: {
  name: string
  username: string
  password: string
  role: StaffRole
}) {
  const username = normalizeUsername(input.username)
  if (!USERNAME_PATTERN.test(username)) {
    throw new StaffError('نام کاربری فقط حروف کوچک انگلیسی، عدد، نقطه و _ — بین ۳ تا ۳۰ حرف.')
  }
  if (input.password.length < MIN_PASSWORD_LENGTH) {
    throw new StaffError(`رمز باید حداقل ${MIN_PASSWORD_LENGTH} کاراکتر باشه.`)
  }

  const taken = await db.user.findFirst({
    where: { OR: [{ username }, { email: staffEmail(username) }] },
    select: { id: true },
  })
  if (taken) throw new StaffError('این نام کاربری قبلاً گرفته شده.')

  const context = await auth.$context
  const hash = await context.password.hash(input.password)
  const userId = randomBytes(16).toString('hex')

  // One transaction: a user without its password row would be a staff account
  // nobody can sign in to.
  await db.$transaction([
    db.user.create({
      data: {
        id: userId,
        name: input.name.trim(),
        email: staffEmail(username),
        emailVerified: true,
        role: input.role,
        username,
        displayUsername: username,
      },
    }),
    db.account.create({
      data: {
        id: randomBytes(16).toString('hex'),
        accountId: userId,
        providerId: 'credential',
        userId,
        password: hash,
      },
    }),
  ])

  return userId
}

/** Sets a new password and signs the account out everywhere. */
export async function setStaffPassword(userId: string, password: string) {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new StaffError(`رمز باید حداقل ${MIN_PASSWORD_LENGTH} کاراکتر باشه.`)
  }
  const context = await auth.$context
  const hash = await context.password.hash(password)

  const { count } = await db.account.updateMany({
    where: { userId, providerId: 'credential' },
    data: { password: hash },
  })
  if (count === 0) throw new StaffError('این حساب رمز عبور نداره.')
}

export async function verifyStaffPassword(userId: string, password: string) {
  const account = await db.account.findFirst({
    where: { userId, providerId: 'credential' },
    select: { password: true },
  })
  if (!account?.password) return false
  const context = await auth.$context
  return context.password.verify({ hash: account.password, password })
}

/** Ends every session of one user — after a reset or removal. */
export async function revokeSessions(userId: string, exceptToken?: string) {
  await db.session.deleteMany({
    where: { userId, ...(exceptToken ? { token: { not: exceptToken } } : {}) },
  })
}
