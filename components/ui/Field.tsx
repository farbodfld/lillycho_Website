'use client'

/**
 * A labelled input.
 *
 * The label is always visible — a placeholder that vanishes the moment you type
 * leaves people guessing what they are filling in. Errors sit next to the field
 * they belong to and are announced, not collected in a summary at the top.
 *
 * Works both ways round: pass `value` + `onChange` for a controlled field, or
 * `name` (+ optional `defaultValue`) to let a `<form action>` collect it. The
 * multi-step custom-order builder needs the first; checkout, which posts to a
 * Server Action, needs the second.
 */

import { useId } from 'react'
import { cn } from '@/lib/cn'

interface Props {
  label: string
  /** Controlled value. Omit when using `name` with a form action. */
  value?: string
  onChange?: (value: string) => void
  /** Uncontrolled: the key this field posts under. */
  name?: string
  defaultValue?: string
  error?: string
  hint?: string
  required?: boolean
  multiline?: boolean
  rows?: number
  inputMode?: 'text' | 'tel' | 'numeric'
  type?: 'text' | 'password'
  /** Usernames, passwords and codes are latin; RTL would scramble them. */
  ltr?: boolean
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
  name,
  defaultValue,
  error,
  hint,
  required,
  multiline,
  rows = 4,
  inputMode,
  type = 'text',
  ltr,
  autoComplete,
  placeholder,
}: Props) {
  const id = useId()
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ')

  // React warns if `value` and `defaultValue` are both present, so only one
  // branch of the pair is ever handed over.
  const binding =
    value !== undefined
      ? {
          value,
          onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
            onChange?.(e.target.value),
        }
      : { defaultValue }

  const shared = {
    id,
    name,
    required,
    placeholder,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy || undefined,
    className: cn(CONTROL, error ? 'border-ruby' : 'border-lilac/30'),
    ...binding,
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
          <input
            {...shared}
            type={type}
            dir={ltr ? 'ltr' : undefined}
            inputMode={inputMode}
            autoComplete={autoComplete}
            autoCapitalize={ltr ? 'none' : undefined}
            spellCheck={ltr ? false : undefined}
          />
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
