'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { signOut } from '@/lib/auth-client'
import { Button } from '@/components/ui/Button'

export function SignOutButton({ redirectTo = '/' }: { redirectTo?: string }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)

  return (
    <Button
      variant="secondary"
      loading={pending}
      onClick={async () => {
        setPending(true)
        await signOut()
        // Refresh so every Server Component re-renders without the session.
        router.replace(redirectTo)
        router.refresh()
      }}
    >
      خروج
    </Button>
  )
}
