'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { linkPhoneAction } from '@/app/actions/sign-in'
import { GoogleMark } from '@/components/auth/GoogleMark'
import { PhoneCodeForm } from '@/components/auth/PhoneCodeForm'
import { useGoogle } from '@/components/auth/useGoogle'
import { Button } from '@/components/ui/Button'

/** Adds a number to sign in with, once its code is confirmed. */
export function LinkPhone({ defaultPhone, noteFa }: { defaultPhone: string; noteFa: string | null }) {
  const [open, setOpen] = useState(false)
  const router = useRouter()
  if (!open) {
    return (
      <Button variant="secondary" onClick={() => setOpen(true)}>
        اضافه کردن شماره
      </Button>
    )
  }
  return (
    <PhoneCodeForm
      defaultPhone={defaultPhone}
      noteFa={noteFa}
      submitFa="تأیید شماره"
      check={linkPhoneAction}
      onDone={() => router.refresh()}
    />
  )
}

/** Connects a Google account to the one that is open. */
export function LinkGoogle() {
  const google = useGoogle('link', '/account')
  return (
    <>
      <Button variant="secondary" onClick={google.start} loading={google.pending}>
        <GoogleMark />
        وصل کردن گوگل
      </Button>
      {google.error && (
        <p role="alert" className="mt-3 text-2xs text-danger">
          {google.error}
        </p>
      )}
    </>
  )
}
