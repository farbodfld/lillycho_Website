'use client'

import { useActionState, useState } from 'react'
import type { AdminActionState } from '@/app/actions/admin-products'
import { STEP, TEXT_LINK } from '@/components/admin/styles'
import { Button } from '@/components/ui/Button'

/** Pieces the panel's forms share. */

export type AdminAction = (state: AdminActionState, formData: FormData) => Promise<AdminActionState>

export function Outcome({ state }: { state: AdminActionState }) {
  if (state.error)
    return (
      <p role="alert" className="w-full text-sm text-danger">
        {state.error}
      </p>
    )
  return state.ok ? (
    <p role="status" className="w-full text-sm text-ok">
      {state.ok}
    </p>
  ) : null
}

export function Toggle({ name, label, defaultChecked }: { name: string; label: string; defaultChecked?: boolean }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold text-strong">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="size-5 shrink-0 accent-violet" />
      {label}
    </label>
  )
}

/** Moves one entry of a list. `label` says which, for people who cannot see it. */
export function MoveButtons({
  action,
  id,
  label,
  index,
  count,
  sideways,
}: {
  action: AdminAction
  id: string
  label: string
  index: number
  count: number
  /** For photos, which stand beside each other. */
  sideways?: boolean
}) {
  const [state, act, pending] = useActionState<AdminActionState, FormData>(action, {})
  const last = index === count - 1
  return (
    <form action={act} className="flex flex-wrap items-center gap-1.5">
      <input type="hidden" name="id" value={id} />
      <button name="move" value="up" disabled={pending || index === 0} className={STEP} aria-label={`جلو بردن ${label}`}>
        {sideways ? '→' : '↑'}
      </button>
      <button name="move" value="down" disabled={pending || last} className={STEP} aria-label={`عقب بردن ${label}`}>
        {sideways ? '←' : '↓'}
      </button>
      {!sideways && (
        <button name="move" value="first" disabled={pending || index === 0} className={STEP} aria-label={`بردن ${label} به اول فهرست`}>
          ⤒
        </button>
      )}
      {state.error && <Outcome state={state} />}
    </form>
  )
}

/** One button that does one thing to one row. */
export function RowAction({
  action,
  fields,
  children,
  label,
}: {
  action: AdminAction
  fields: Record<string, string>
  children: React.ReactNode
  label?: string
}) {
  const [state, act, pending] = useActionState<AdminActionState, FormData>(action, {})
  return (
    <form action={act} className="contents">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button type="submit" disabled={pending} aria-label={label} className={TEXT_LINK}>
        {children}
      </button>
      <Outcome state={state} />
    </form>
  )
}

/** Asks once more before something is gone. */
export function DeleteAction({
  action,
  fields,
  label,
  question,
}: {
  action: AdminAction
  fields: Record<string, string>
  label: string
  question: string
}) {
  const [asking, setAsking] = useState(false)
  const [state, act, pending] = useActionState<AdminActionState, FormData>(async (previous, formData) => {
    const next = await action(previous, formData)
    setAsking(false)
    return next
  }, {})

  return (
    <>
      {asking ? (
        <form action={act} className="flex w-full flex-wrap items-center gap-2 rounded-xl border border-danger p-3">
          {Object.entries(fields).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <p className="w-full text-sm text-strong">{question}</p>
          <Button type="submit" variant="secondary" loading={pending}>
            بله، حذف کن
          </Button>
          <Button type="button" variant="ghost" onClick={() => setAsking(false)}>
            نه
          </Button>
        </form>
      ) : (
        <button type="button" onClick={() => setAsking(true)} aria-label={label} className={`${TEXT_LINK} text-danger`}>
          حذف
        </button>
      )}
      <Outcome state={state} />
    </>
  )
}
