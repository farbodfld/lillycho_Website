'use client'

import { createAuthClient } from 'better-auth/react'
import { inferAdditionalFields, usernameClient } from 'better-auth/client/plugins'
// Type only — erased at build time, so no server code reaches the browser.
import type { auth } from '@/lib/auth'

/** Browser-side auth. Same origin, so no baseURL is needed. */
export const authClient = createAuthClient({
  plugins: [usernameClient(), inferAdditionalFields<typeof auth>()],
})

export const { signIn, signOut, useSession } = authClient
