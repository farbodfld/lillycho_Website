import 'server-only'
import { cache } from 'react'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { auth, type Session } from '@/lib/auth'
import { isStaffRole } from '@/lib/staff'

/**
 * The data access layer.
 *
 * Server Functions are reachable by a direct POST, not only through the UI that
 * renders their button — the Next.js docs are explicit about this. So "the page
 * didn't show the control" is not authorization. **Every** Server Action and
 * every admin route calls one of these first.
 *
 * `cache` memoises the lookup for the duration of one render pass, so a page
 * that checks the session in five places still hits the session store once.
 */

export const getSession = cache(async (): Promise<Session | null> => {
  return auth.api.getSession({ headers: await headers() })
})

/**
 * The session read straight from the database, skipping the five-minute
 * cookie cache. Staff checks use this, so a removed admin or a reset password
 * takes effect on the next request rather than up to five minutes later.
 */
const getFreshSession = cache(async (): Promise<Session | null> => {
  return auth.api.getSession({
    headers: await headers(),
    query: { disableCookieCache: true },
  })
})

/** The signed-in customer, or a redirect to sign-in. */
export async function requireUser() {
  const session = await getSession()
  if (!session?.user) redirect('/sign-in')
  return session.user
}

export async function isAdmin(): Promise<boolean> {
  const session = await getSession()
  return isStaffRole(session?.user?.role)
}

/**
 * The signed-in staff member, or null — without redirecting. Read fresh, like
 * `requireAdmin`: the login page must agree with the panel about who is
 * signed in, or a revoked session bounces between the two forever.
 */
export async function getStaff() {
  const session = await getFreshSession()
  return session?.user && isStaffRole(session.user.role) ? session.user : null
}

/**
 * Signed-in staff (owner or admin), or out to the staff login.
 *
 * A customer signed in with Google is sent there too: their session is valid,
 * but it is not a staff session, and staff sign in separately.
 */
export async function requireAdmin() {
  const session = await getFreshSession()
  if (!session?.user || !isStaffRole(session.user.role)) redirect('/admin/login')
  return { ...session.user, role: session.user.role, sessionToken: session.session.token }
}

/** Only an owner manages who else has access to the panel. */
export async function requireOwner() {
  const admin = await requireAdmin()
  if (admin.role !== 'owner') redirect('/admin')
  return admin
}
