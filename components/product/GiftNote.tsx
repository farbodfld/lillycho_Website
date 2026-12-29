'use client'

import { useId } from 'react'
import { formatToman } from '@/lib/format'

/**
 * «هدیه‌ست»: a tick, and the text for the card once it is ticked. The product
 * page keeps the text in the cart; checkout posts it with the order.
 */
export function GiftNote({
  note,
  onChange,
  onLeave,
  priceToman,
  error,
}: {
  /** Null while it is not a gift. */
  note: string | null
  onChange: (note: string | null) => void
  onLeave?: () => void
  priceToman: number
  error?: string
}) {
  const id = useId()
  return (
    <>
      <label className="flex cursor-pointer items-start gap-3.5 py-3.5">
        <input
          type="checkbox"
          name="gift"
          checked={note !== null}
          onChange={(event) => onChange(event.target.checked ? '' : null)}
          className="mt-0.5 size-6 shrink-0 accent-violet"
        />
        <span className="leading-relaxed">
          <strong className="block font-bold text-strong">هدیه‌ست، کارت پیام هم بذارید</strong>
          <span className="text-sm">
            متنش رو همین‌جا بنویس{priceToman > 0 && `. هزینه‌ی کارت ${formatToman(priceToman)}`}
          </span>
        </span>
      </label>
      {note !== null && (
        <div className="pb-3.5">
          <textarea
            id={id}
            name="giftNoteFa"
            aria-label="متن کارت پیام"
            rows={2}
            maxLength={300}
            value={note}
            onChange={(event) => onChange(event.target.value)}
            onBlur={onLeave}
            placeholder="مثلاً: تولدت مبارک نازنین!"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            className="w-full resize-none border-[1.5px] border-edge bg-page px-3.5 py-3 text-base text-strong placeholder:text-soft aria-invalid:border-danger"
          />
          {error && (
            <p id={`${id}-error`} role="alert" className="mt-1.5 text-2xs text-danger">
              {error}
            </p>
          )}
        </div>
      )}
    </>
  )
}
