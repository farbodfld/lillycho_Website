'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useCart } from '@/context/CartContext'
import { Button } from '@/components/ui/Button'

/** Puts the course in the cart and goes straight to checkout. */
export function BuyCourse({ variantId }: { variantId: string }) {
  const { add } = useCart()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const buy = async () => {
    setBusy(true)
    const refused = await add(variantId, 1, { quiet: true })
    setError(refused)
    if (refused) setBusy(false)
    else router.push('/checkout')
  }

  return (
    <div>
      <Button variant="buy" size="lg" loading={busy} onClick={() => void buy()}>
        ثبت‌نام در دوره
      </Button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
