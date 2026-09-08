'use client'

/**
 * A labelled input.
 *
 * The label is always visible — a placeholder that vanishes the moment you type
 * leaves people guessing what they are filling in. Errors sit next to the field
 * they belong to and are announced, not collected in a summary at the top.
 */

import { useId } from 'react'
import { cn } from '@/lib/cn'

interface Props {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  hint?: string
  required?: boolean
  multiline?: boolean
  rows?: number
  inputMode?: 'text' | 'tel' | 'numeric'
  autoComplete?: string
  placeholder?: string
}

const CONTROL =
  'w-full min-h-12 border bg-transparent px-4 py-3 text-base text-cream transition-colors ' +
  'placeholder:text-lilac/60 hover:border-lilac/60'

export function Field({
  label,
  value,
  onChange,
  error,
  hint,
  required,
  multiline,
  rows = 4,
  inputMode,
  autoComplete,
  placeholder,
}: Props) {
  const id = useId()
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ')

  const shared = {
    id,
    value,
    required,
    placeholder,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy || undefined,
    className: cn(CONTROL, error ? 'border-ruby' : 'border-lilac/30'),
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange(e.target.value),
  }

  return (
    <div>
      <label htmlFor={id} className="block text-sm text-mauve">
        {label}
        {required && (
          <span className="ms-1 text-gold" aria-hidden>
            *
          </span>
        )}
      </label>

      <div className="mt-2">
        {multiline ? (
          <textarea {...shared} rows={rows} className={cn(shared.className, 'min-h-28 leading-loose')} />
        ) : (
          <input {...shared} type="text" inputMode={inputMode} autoComplete={autoComplete} />
        )}
      </div>

      {hint && !error && (
        <p id={hintId} className="mt-1.5 text-2xs text-lilac">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="mt-1.5 text-2xs text-ruby">
          {error}
        </p>
      )}
    </div>
  )
}
