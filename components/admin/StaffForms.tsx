'use client'

import { startTransition, useActionState, useState } from 'react'
import { useRouter } from 'next/navigation'
import { signIn } from '@/lib/auth-client'
import {
  changeOwnPasswordAction,
  createAdminAction,
  recoverOwnerPasswordAction,
  removeAdminAction,
  resetAdminPasswordAction,
  setupOwnerAction,
  type StaffState,
} from '@/app/actions/staff'
import { Button, ButtonLink } from '@/components/ui/Button'
import { CopyButton } from '@/components/ui/CopyButton'
import { Field } from '@/components/ui/Field'

function Result({ state }: { state: StaffState }) {
  if (state.error) {
    return (
      <p role="alert" className="text-sm text-danger">
        {state.error}
      </p>
    )
  }
  if (state.ok) return <p className="text-sm text-ok">{state.ok}</p>
  return null
}

const PASSWORD_HINT = 'حداقل ۱۰ کاراکتر.'
const USERNAME_HINT = 'حروف کوچک انگلیسی، عدد، نقطه یا _ — مثلاً sara.k'

/**
 * Staff sign-in. Goes through Better Auth's HTTP endpoint rather than a Server
 * Action on purpose: that endpoint is rate limited (lib/auth.ts).
 */
export function StaffLoginForm() {
  const router = useRouter()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return (
    <form
      className="grid gap-5"
      onSubmit={async (event) => {
        event.preventDefault()
        setPending(true)
        setError(null)
        const { error: failure } = await signIn.username({
          username: username.trim().toLowerCase(),
          password,
        })
        if (failure) {
          setError(
            failure.status === 429
              ? 'تعداد تلاش‌ها زیاد شد. یک دقیقه صبر کن و دوباره امتحان کن.'
              : 'نام کاربری یا رمز درست نیست.',
          )
          setPending(false)
          return
        }
        router.replace('/admin')
        router.refresh()
      }}
    >
      <Field
        label="نام کاربری"
        value={username}
        onChange={setUsername}
        autoComplete="username"
        ltr
        required
      />
      <Field
        label="رمز عبور"
        value={password}
        onChange={setPassword}
        type="password"
        autoComplete="current-password"
        ltr
        required
      />
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" loading={pending} className="w-full">
        ورود به پنل
      </Button>
    </form>
  )
}

/** Shows the owner a new random password, once. Only the demo has this. */
export function RecoverForm() {
  const [state, act, pending] = useActionState(recoverOwnerPasswordAction, {})

  if (state.password) {
    return (
      <div role="status" className="rounded-2xl border border-line bg-surface p-4">
        <p className="text-sm font-bold text-ok">رمز تازه ساخته شد.</p>
        <p dir="ltr" data-password className="my-3 text-center font-mono text-xl break-all text-strong select-all">
          {state.password}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <CopyButton text={state.password} label="کپی رمز تازه" />
          <ButtonLink href="/admin/login">ورود به پنل</ButtonLink>
        </div>
        <p className="mt-3 text-sm leading-loose text-body">
          همین الان کپیش کن: وقتی از این صفحه بری، دیگه نشون داده نمی‌شه. بعد از ورود می‌تونی از «مدیرها و رمز» عوضش کنی.
        </p>
      </div>
    )
  }

  return (
    <form
      // Sent by hand so that a wrong name stays in the field.
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        startTransition(() => act(data))
      }}
      className="grid gap-5"
    >
      <Field label="نام کاربری مدیر اصلی" name="username" autoComplete="username" ltr required />
      <Result state={state} />
      <Button type="submit" size="lg" loading={pending} className="w-full">
        ساختن رمز تازه
      </Button>
    </form>
  )
}

/** The first visit on a fresh database: create the owner account. */
export function OwnerSetupForm({ needsCode }: { needsCode: boolean }) {
  const [state, formAction, pending] = useActionState(setupOwnerAction, {})

  return (
    <form action={formAction} className="grid gap-5">
      {needsCode && (
        <Field
          label="کد راه‌اندازی"
          name="setupCode"
          hint="مقدار ADMIN_SETUP_CODE از تنظیمات سرور. فقط همین یک بار لازمه."
          autoComplete="off"
          ltr
          required
        />
      )}
      <Field label="اسم شما" name="name" autoComplete="name" required />
      <Field label="نام کاربری" name="username" hint={USERNAME_HINT} autoComplete="username" ltr required />
      <Field
        label="رمز عبور"
        name="password"
        type="password"
        hint={PASSWORD_HINT}
        autoComplete="new-password"
        ltr
        required
      />
      <Field label="تکرار رمز" name="confirm" type="password" autoComplete="new-password" ltr required />
      <Result state={state} />
      <Button type="submit" size="lg" loading={pending} className="w-full">
        ساخت حساب مدیر اصلی
      </Button>
    </form>
  )
}

export function CreateAdminForm() {
  const [state, formAction, pending] = useActionState(createAdminAction, {})

  return (
    <form action={formAction} className="grid max-w-2xl gap-5 sm:grid-cols-2">
      <Field label="اسم" name="name" required />
      <Field label="نام کاربری" name="username" hint={USERNAME_HINT} autoComplete="off" ltr required />
      <Field
        label="رمز عبور"
        name="password"
        type="password"
        hint={PASSWORD_HINT}
        autoComplete="new-password"
        ltr
        required
      />
      <Field label="تکرار رمز" name="confirm" type="password" autoComplete="new-password" ltr required />

      <fieldset className="sm:col-span-2">
        <legend className="text-sm text-body">سطح دسترسی</legend>
        <div className="mt-2 flex flex-wrap gap-x-6">
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-body">
            <input type="radio" name="role" value="admin" defaultChecked className="size-5 accent-violet" />
            مدیر — همه‌ی بخش‌های فروشگاه
          </label>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-body">
            <input type="radio" name="role" value="owner" className="size-5 accent-violet" />
            مدیر اصلی — به‌اضافه‌ی مدیریت مدیرها
          </label>
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
        <Button type="submit" loading={pending}>
          ساخت حساب
        </Button>
        <Result state={state} />
      </div>
    </form>
  )
}

/** Reset and remove, for one staff member other than yourself. */
export function StaffRowActions({ userId, username }: { userId: string; username: string }) {
  const [mode, setMode] = useState<'idle' | 'reset' | 'remove'>('idle')
  const [resetState, resetAction, resetting] = useActionState(resetAdminPasswordAction, {})
  const [removeState, removeAction, removing] = useActionState(removeAdminAction, {})

  if (mode === 'reset') {
    return (
      <form action={resetAction} className="mt-4 grid max-w-lg gap-4 sm:grid-cols-2">
        <input type="hidden" name="userId" value={userId} />
        <Field label="رمز جدید" name="password" type="password" hint={PASSWORD_HINT} autoComplete="new-password" ltr required />
        <Field label="تکرار رمز" name="confirm" type="password" autoComplete="new-password" ltr required />
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <Button type="submit" loading={resetting}>
            ذخیره رمز
          </Button>
          <Button type="button" variant="ghost" onClick={() => setMode('idle')}>
            بی‌خیال
          </Button>
          <Result state={resetState} />
        </div>
      </form>
    )
  }

  if (mode === 'remove') {
    return (
      <form action={removeAction} className="mt-4 flex flex-wrap items-center gap-3">
        <input type="hidden" name="userId" value={userId} />
        <p className="text-sm text-body">
          حساب <span dir="ltr">{username}</span> حذف بشه؟
        </p>
        <Button type="submit" variant="secondary" loading={removing}>
          بله، حذف کن
        </Button>
        <Button type="button" variant="ghost" onClick={() => setMode('idle')}>
          نه
        </Button>
        <Result state={removeState} />
      </form>
    )
  }

  return (
    <div className="mt-2 flex flex-wrap gap-x-5">
      <button
        type="button"
        onClick={() => setMode('reset')}
        className="inline-flex min-h-11 min-w-11 items-center text-sm text-body underline underline-offset-4 hover:text-strong"
      >
        تعیین رمز جدید
      </button>
      <button
        type="button"
        onClick={() => setMode('remove')}
        className="inline-flex min-h-11 min-w-11 items-center text-sm text-soft underline underline-offset-4 hover:text-danger"
      >
        حذف
      </button>
      <Result state={resetState.ok ? resetState : removeState} />
    </div>
  )
}

export function ChangeOwnPasswordForm() {
  const [state, formAction, pending] = useActionState(changeOwnPasswordAction, {})

  return (
    <form action={formAction} className="grid max-w-2xl gap-5 sm:grid-cols-3">
      <Field label="رمز فعلی" name="current" type="password" autoComplete="current-password" ltr required />
      <Field label="رمز جدید" name="password" type="password" hint={PASSWORD_HINT} autoComplete="new-password" ltr required />
      <Field label="تکرار رمز جدید" name="confirm" type="password" autoComplete="new-password" ltr required />
      <div className="flex flex-wrap items-center gap-4 sm:col-span-3">
        <Button type="submit" loading={pending}>
          تغییر رمز
        </Button>
        <Result state={state} />
      </div>
    </form>
  )
}
