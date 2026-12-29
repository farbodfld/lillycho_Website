'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'

interface Account {
  role?: string | null
  email?: string | null
  phone?: string | null
}

/** Where somebody signs in or out. Arriving or leaving there is when to ask again. */
const DOORS = /^\/(?:sign-in|account|admin\/login|admin)(?=\/|$)/

/**
 * Who is signed in, or null. Asked by the browser so that pages can stay
 * prerendered, and only once the page is there: it changes one link. The
 * library for signing in is loaded on the pages that sign people in.
 */
export function useAccount(): Account | null {
  const door = DOORS.exec(usePathname())?.[0] ?? ''
  const [account, setAccount] = useState<Account | null>(null)

  useEffect(() => {
    const leaving = new AbortController()
    const { signal } = leaving
    const ask = () => {
      fetch('/api/auth/get-session', { signal })
        .then((response) => (response.ok ? response.json() : null))
        .then((session: { user?: Account } | null) => setAccount(session?.user ?? null))
        // Unknown is treated as signed out: the link then leads to signing in.
        .catch(() => {})
    }
    if (document.readyState === 'complete') ask()
    else window.addEventListener('load', () => setTimeout(() => signal.aborted || ask(), 0), { once: true, signal })
    return () => leaving.abort()
  }, [door])

  return account
}
