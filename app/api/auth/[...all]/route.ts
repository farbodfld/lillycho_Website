import { auth } from '@/lib/auth'
import { toNextJsHandler } from 'better-auth/next-js'

/** Every Better Auth endpoint — sign-in, callback, session, sign-out. */
export const { GET, POST } = toNextJsHandler(auth)
