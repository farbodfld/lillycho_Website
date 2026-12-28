'use client'

import { useEffect, useState } from 'react'
import { authClient } from '@/lib/auth-client'
import { GOOGLE_SILENT } from '@/lib/google'

const REACH_MS = 5_000

/**
 * Whether this browser can reach Google. Asked before leaving: on a network
 * that blocks it, the visitor would otherwise be left at a page that never
 * loads, with no way back to us.
 */
async function reachable() {
  try {
    await fetch('https://accounts.google.com/generate_204', {
      mode: 'no-cors',
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(REACH_MS),
    })
    return true
  } catch {
    return false
  }
}

/** Goes to Google to sign in, or to connect it to the account that is open. */
export function useGoogle(mode: 'sign-in' | 'link', next: string) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Coming back with the browser's back button shows the page as it was left.
  useEffect(() => {
    const reset = () => setPending(false)
    window.addEventListener('pageshow', reset)
    return () => window.removeEventListener('pageshow', reset)
  }, [])

  const start = async () => {
    setPending(true)
    setError(null)
    if (await reachable()) {
      const options = {
        provider: 'google' as const,
        callbackURL: next,
        errorCallbackURL: mode === 'link' ? next : `/sign-in?next=${encodeURIComponent(next)}`,
      }
      const result = await (mode === 'link'
        ? authClient.linkSocial(options)
        : authClient.signIn.social(options)
      ).catch(() => null)
      // The browser is already on its way.
      if (result?.data) return
    }
    setError(GOOGLE_SILENT)
    setPending(false)
  }

  return { start, pending, error }
}
