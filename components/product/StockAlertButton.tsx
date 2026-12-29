'use client'

import { useId, useState } from 'react'
import { createStockAlertAction } from '@/app/actions/requests'
import { realEmail } from '@/lib/account-email'
import { useSession } from '@/lib/auth-client'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'

/**
 * «خبرم کن» — the button on a sold-out flavour.
 *
 * It records who to tell, and the admin putting stock back tells them. On the
 * product's own page the form opens in place; in a list it opens in a sheet.
 */
export function StockAlertButton({
  variantId,
  productNameFa,
  inSheet = false,
}: {
  variantId: string
  productNameFa: string
  inSheet?: boolean
}) {
  const [open, setOpen] = useState(false)

  if (inSheet) {
    return (
      <>
        <Button
          variant="secondary"
          className="border-plum text-plum"
          aria-haspopup="dialog"
          aria-label={`خبرم کن: ${productNameFa}`}
          onClick={() => setOpen(true)}
        >
          خبرم کن
        </Button>
        {open && (
          <Sheet label={`خبرم کن: ${productNameFa}`} onClose={() => setOpen(false)}>
            <h2 className="pe-12 text-lg font-bold text-strong">{productNameFa} که آماده شد خبرت کنیم؟</h2>
            <p className="mt-1 mb-4 text-sm">شماره یا ایمیلت رو بذار، بچ بعدی که آماده شد خبرت می‌کنیم.</p>
            <AlertForm variantId={variantId} onCancel={() => setOpen(false)} />
          </Sheet>
        )}
      </>
    )
  }

  return (
    <div className="mt-9">
      {open ? (
        <AlertForm variantId={variantId} onCancel={() => setOpen(false)} />
      ) : (
        <>
          <Button size="lg" variant="secondary" onClick={() => setOpen(true)}>
            خبرم کن
          </Button>
          <p className="mt-3 max-w-sm text-2xs leading-loose text-soft">
            این طعم فعلاً تموم شده. شماره یا ایمیلت رو بذار، بچ بعدی که آماده شد خبرت می‌کنیم.
          </p>
        </>
      )}
    </div>
  )
}

function AlertForm({ variantId, onCancel }: { variantId: string; onCancel: () => void }) {
  // Read on the client: the pages are prerendered, and reading the session on
  // the server would make all of them dynamic for one convenience.
  const { data: session } = useSession()
  const known = session?.user ? realEmail(session.user.email) || session.user.phone || '' : ''
  const [typed, setTyped] = useState<string | null>(null)
  const contact = typed ?? known
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState<{ ok?: string; error?: string }>({})
  const id = useId()

  if (message.ok) {
    return (
      <p role="status" className="text-sm font-semibold text-ok">
        {message.ok}
      </p>
    )
  }

  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault()
        setPending(true)
        setMessage({})
        try {
          const result = await createStockAlertAction({ variantId, contact })
          setMessage(result.ok ? { ok: 'ثبت شد. به‌محض موجود شدن خبرت می‌کنیم 💜' } : { error: result.message })
        } catch {
          setMessage({ error: 'ارتباط با سایت برقرار نشد. دوباره امتحان کن.' })
        }
        setPending(false)
      }}
      className="max-w-sm"
    >
      <label htmlFor={id} className="block text-sm font-semibold text-strong">
        ایمیل یا شماره موبایل
      </label>
      <input
        id={id}
        value={contact}
        onChange={(event) => setTyped(event.target.value)}
        required
        className="mt-2 min-h-12 w-full border border-edge bg-surface px-4 py-3 text-base text-strong placeholder:text-soft"
        placeholder="you@example.com یا ۰۹۱۲…"
      />

      {message.error && (
        <p role="alert" className="mt-2 text-2xs text-danger">
          {message.error}
        </p>
      )}

      <div className="mt-4 flex gap-3">
        <Button type="submit" loading={pending}>
          ثبت
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          بی‌خیال
        </Button>
      </div>
    </form>
  )
}
