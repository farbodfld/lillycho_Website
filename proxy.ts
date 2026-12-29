import { NextResponse, type NextRequest } from 'next/server'
import { getSessionCookie } from 'better-auth/cookies'

/**
 * Proxy — what used to be `middleware.ts` before Next.js 16 renamed it.
 *
 * This does **optimistic** redirects only: it looks for a session cookie and
 * bounces obviously-signed-out visitors away from the private areas so they get
 * a sign-in page instead of a flash of empty dashboard.
 *
 * It is not authorization. A cookie can be forged, and this never reads the
 * role. The real checks are `requireUser()` / `requireAdmin()` in
 * lib/auth/dal.ts, which every protected page and every Server Action calls.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  // Signing in, and a forgotten password: the admin pages for signed-out staff.
  if (pathname === '/admin/login' || pathname === '/admin/recover') return NextResponse.next()

  const hasSession = getSessionCookie(request)
  if (hasSession) return NextResponse.next()

  // Two doors: staff sign in with a username, customers with Google.
  if (pathname.startsWith('/admin')) {
    return NextResponse.redirect(new URL('/admin/login', request.url))
  }
  const signIn = new URL('/sign-in', request.url)
  signIn.searchParams.set('next', pathname)
  return NextResponse.redirect(signIn)
}

export const config = {
  matcher: ['/account/:path*', '/admin/:path*'],
}
