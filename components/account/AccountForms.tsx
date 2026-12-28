'use client'

import { useActionState, useState } from 'react'
import {
  deleteAddressAction,
  saveAddressAction,
  setDefaultAddressAction,
  updateProfileAction,
  type AccountState,
} from '@/app/actions/account'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'

function Result({ state }: { state: AccountState }) {
  if (state.error) {
    return (
      <p role="alert" className="text-2xs text-ruby">
        {state.error}
      </p>
    )
  }
  if (state.ok) return <p className="text-2xs text-leaf">{state.ok}</p>
  return null
}

export function ProfileForm({ name, phone }: { name: string; phone: string }) {
  const [state, formAction, pending] = useActionState(updateProfileAction, {})

  return (
    <form action={formAction} className="grid max-w-md gap-5">
      <Field label="نام و نام خانوادگی" name="name" defaultValue={name} autoComplete="name" required />
      <Field
        label="شماره موبایل"
        name="phone"
        defaultValue={phone}
        hint="برای هماهنگی ارسال. مثلاً ۰۹۱۲۳۴۵۶۷۸۹"
        inputMode="tel"
        autoComplete="tel"
      />
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" loading={pending}>
          ذخیره
        </Button>
        <Result state={state} />
      </div>
    </form>
  )
}

export interface AddressView {
  id: string
  fullName: string
  phone: string
  province: string
  city: string
  line1: string
  postalCode: string | null
  isDefault: boolean
}

export function AddressForm({
  address,
  defaults,
  onDone,
}: {
  address?: AddressView
  defaults?: { fullName: string; phone: string }
  onDone?: () => void
}) {
  const [state, formAction, pending] = useActionState(
    async (prev: AccountState, formData: FormData) => {
      const next = await saveAddressAction(prev, formData)
      if (next.ok) onDone?.()
      return next
    },
    {},
  )

  return (
    <form action={formAction} className="grid max-w-lg gap-5">
      {address && <input type="hidden" name="id" value={address.id} />}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          label="گیرنده"
          name="fullName"
          defaultValue={address?.fullName ?? defaults?.fullName}
          autoComplete="name"
          required
        />
        <Field
          label="موبایل گیرنده"
          name="phone"
          defaultValue={address?.phone ?? defaults?.phone}
          inputMode="tel"
          autoComplete="tel"
          required
        />
        <Field label="استان" name="province" defaultValue={address?.province} required />
        <Field label="شهر" name="city" defaultValue={address?.city} required />
      </div>
      <Field
        label="نشانی"
        name="line1"
        defaultValue={address?.line1}
        hint="خیابان، کوچه، پلاک، واحد."
        multiline
        rows={3}
        required
      />
      <Field
        label="کد پستی"
        name="postalCode"
        defaultValue={address?.postalCode ?? ''}
        hint="اختیاری، ۱۰ رقم."
        inputMode="numeric"
        autoComplete="postal-code"
      />
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" loading={pending}>
          ذخیره آدرس
        </Button>
        <Result state={state} />
      </div>
    </form>
  )
}

/** One saved address: shown, and editable in place. */
export function AddressCard({ address }: { address: AddressView }) {
  const [editing, setEditing] = useState(false)
  const [defaultState, defaultAction, settingDefault] = useActionState(setDefaultAddressAction, {})
  const [deleteState, deleteAction, deleting] = useActionState(deleteAddressAction, {})

  if (editing) {
    return (
      <div className="border border-gold/40 p-5">
        <AddressForm address={address} onDone={() => setEditing(false)} />
        <button
          type="button"
          onClick={() => setEditing(false)}
          className="mt-3 inline-flex min-h-11 min-w-11 items-center text-2xs text-lilac underline underline-offset-4 hover:text-cream"
        >
          بی‌خیال
        </button>
      </div>
    )
  }

  return (
    <div className="border border-lilac/20 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <p className="text-sm text-cream">
          {address.fullName} <span className="text-2xs text-lilac">{address.phone}</span>
        </p>
        {address.isDefault && <span className="text-2xs text-gold">پیش‌فرض</span>}
      </div>
      <p className="mt-2 text-sm leading-loose text-mauve">
        {address.province}، {address.city}، {address.line1}
        {address.postalCode && ` — کد پستی ${address.postalCode}`}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-x-5">
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="inline-flex min-h-11 min-w-11 items-center text-2xs text-mauve underline underline-offset-4 hover:text-cream"
        >
          ویرایش
        </button>
        {!address.isDefault && (
          <form action={defaultAction}>
            <input type="hidden" name="id" value={address.id} />
            <button
              type="submit"
              disabled={settingDefault}
              className="inline-flex min-h-11 min-w-11 items-center text-2xs text-mauve underline underline-offset-4 hover:text-cream disabled:opacity-50"
            >
              پیش‌فرض کن
            </button>
          </form>
        )}
        <form action={deleteAction}>
          <input type="hidden" name="id" value={address.id} />
          <button
            type="submit"
            disabled={deleting}
            className="inline-flex min-h-11 min-w-11 items-center text-2xs text-lilac underline underline-offset-4 hover:text-ruby disabled:opacity-50"
          >
            حذف
          </button>
        </form>
        <Result state={defaultState.error ? defaultState : deleteState} />
      </div>
    </div>
  )
}

export function NewAddress({ defaults }: { defaults: { fullName: string; phone: string } }) {
  const [open, setOpen] = useState(false)
  if (!open) {
    return (
      <Button variant="secondary" onClick={() => setOpen(true)}>
        افزودن آدرس
      </Button>
    )
  }
  return (
    <div className="border border-gold/40 p-5">
      <AddressForm defaults={defaults} onDone={() => setOpen(false)} />
    </div>
  )
}
