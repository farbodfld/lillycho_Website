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
  'w-full min-h-12 border bg-surface px-4 py-3 text-base text-strong transition-colors ' +
  'placeholder:text-soft hover:border-brand'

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
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined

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
    'aria-describedby': describedBy,
    className: cn(CONTROL, error ? 'border-danger' : 'border-edge'),
    ...binding,
  }

  return (
    <Shell id={id} label={label} required={required} hint={hint} error={error}>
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
    </Shell>
  )
}

/** One of a list, with the browser's own picker. */
export function SelectField({
  label,
  name,
  value,
  onChange,
  placeholder,
  options,
  error,
  required,
  disabled,
  autoComplete,
}: {
  label: string
  name?: string
  value: string
  onChange: (value: string) => void
  /** Shown while nothing is chosen. */
  placeholder: string
  options: readonly string[]
  error?: string
  required?: boolean
  disabled?: boolean
  autoComplete?: string
}) {
  const id = useId()
  return (
    <Shell id={id} label={label} required={required} error={error}>
      <select
        id={id}
        name={name}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required={required}
        disabled={disabled}
        autoComplete={autoComplete}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={cn(CONTROL, 'disabled:opacity-60', error ? 'border-danger' : 'border-edge')}
      >
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    </Shell>
  )
}

function Shell({
  id,
  label,
  required,
  hint,
  error,
  children,
}: {
  id: string
  label: string
  required?: boolean
  hint?: string
  error?: string
  children: React.ReactNode
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm text-body">
        {label}
        {required && (
          <span className="ms-1 text-brand" aria-hidden>
            *
          </span>
        )}
      </label>
      <div className="mt-2">{children}</div>
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1.5 text-2xs text-soft">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-2xs text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
