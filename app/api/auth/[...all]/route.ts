import { NextResponse } from 'next/server'
import { toNextJsHandler } from 'better-auth/next-js'
import { auth } from '@/lib/auth'
import { GOOGLE_TIMEOUT_MS } from '@/lib/google'

/** Better Auth's endpoints: Google and its callback, staff login, session, sign-out. */
const handler = toNextJsHandler(auth)
export const { POST } = handler

export async function GET(request: Request) {
  if (!new URL(request.url).pathname.endsWith('/callback/google')) return handler.GET(request)

  // Here our server asks Google's who this is. When it does not answer, the
  // visitor goes back to a page with another way in, not to a blank one.
  let timer: NodeJS.Timeout | undefined
  const answer = handler.GET(request)
  answer.catch(() => {})
  const silence = new Promise<Response>((resolve) => {
    timer = setTimeout(
      () => resolve(NextResponse.redirect(new URL('/sign-in?error=timeout', request.url))),
      GOOGLE_TIMEOUT_MS,
    )
  })
  try {
    return await Promise.race([answer, silence])
  } finally {
    clearTimeout(timer)
  }
}
