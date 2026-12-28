'use client'

import { useState } from 'react'
import { createStockAlertAction } from '@/app/actions/requests'
import { realEmail } from '@/lib/account-email'
import { useSession } from '@/lib/auth-client'
import { Button } from '@/components/ui/Button'

/**
 * «خبرم کن» — the button on a sold-out flavour.
 *
 * Out-of-stock products keep their page because the breadth of the flavour
 * range is part of the brand's story. This is what makes that useful rather
 * than merely decorative: it records who to tell, and the admin putting stock
 * back tells them.
 */
export function StockAlertButton({ variantId }: { variantId: string }) {
  // Read on the client: product pages are prerendered, and reading the session
  // on the server would make all of them dynamic for one convenience.
  const { data: session } = useSession()
  const [open, setOpen] = useState(false)
  const [contact, setContact] = useState('')
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState<{ ok?: string; error?: string }>({})

  if (message.ok) {
    return (
      <div className="mt-9">
        <p className="text-sm text-leaf">{message.ok}</p>
      </div>
    )
  }

  return (
    <div className="mt-9">
      {!open ? (
        <>
          <Button
            size="lg"
            variant="secondary"
            onClick={() => {
              if (!contact && session?.user) {
                setContact(realEmail(session.user.email) || session.user.phone || '')
              }
              setOpen(true)
            }}
          >
            خبرم کن
          </Button>
          <p className="mt-3 max-w-sm text-2xs leading-loose text-lilac">
            این طعم فعلاً تموم شده. شماره یا ایمیلت رو بذار، بچ بعدی که آماده شد خبرت می‌کنیم.
          </p>
        </>
      ) : (
        <form
          onSubmit={async (event) => {
            event.preventDefault()
            setPending(true)
            setMessage({})
            try {
              const result = await createStockAlertAction({ variantId, contact })
              setMessage(
                result.ok
                  ? { ok: 'ثبت شد. به‌محض موجود شدن خبرت می‌کنیم 💜' }
                  : { error: result.message },
              )
            } catch {
              setMessage({ error: 'ارتباط با سایت برقرار نشد. دوباره امتحان کن.' })
            }
            setPending(false)
          }}
          className="max-w-sm"
        >
          <label htmlFor="alert-contact" className="block text-sm text-mauve">
            ایمیل یا شماره موبایل
          </label>
          <input
            id="alert-contact"
            value={contact}
            onChange={(event) => setContact(event.target.value)}
            required
            className="mt-2 min-h-12 w-full border border-lilac/30 bg-transparent px-4 py-3 text-base text-cream"
            placeholder="you@example.com یا ۰۹۱۲…"
          />

          {message.error && (
            <p role="alert" className="mt-2 text-2xs text-ruby">
              {message.error}
            </p>
          )}

          <div className="mt-4 flex gap-3">
            <Button type="submit" loading={pending}>
              ثبت
            </Button>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              بی‌خیال
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}
