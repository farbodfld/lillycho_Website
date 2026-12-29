'use client'

import { useEffect, useRef, useState } from 'react'
import { requestCodeAction, type SentCode } from '@/app/actions/sign-in'
import { toPersianDigits } from '@/lib/format'
import type { Result } from '@/lib/result'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'

const OFFLINE = 'ارتباط با سایت برقرار نشد. اینترنتت رو چک کن و دوباره امتحان کن.'

/**
 * A phone number, then the code sent to it. Used to sign in and to add a number
 * to an account; `check` decides which, and `onDone` what happens after.
 */
export function PhoneCodeForm({
  defaultPhone = '',
  noteFa,
  submitFa,
  check,
  onDone,
}: {
  defaultPhone?: string
  /** Said under the number, e.g. that the demo sends no messages. */
  noteFa: string | null
  submitFa: string
  check: (input: { phone: string; code: string }) => Promise<Result>
  onDone: () => void
}) {
  const [phone, setPhone] = useState(defaultPhone)
  const [code, setCode] = useState('')
  const [sent, setSent] = useState<SentCode | null>(null)
  const [wait, setWait] = useState(0)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const codeStep = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (wait <= 0) return
    const timer = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(timer)
  }, [wait])

  useEffect(() => {
    if (sent) codeStep.current?.querySelector('input')?.focus()
  }, [sent])

  const run = async (task: () => Promise<string | null>) => {
    setPending(true)
    setError(null)
    try {
      setError(await task())
    } catch {
      setError(OFFLINE)
    }
    setPending(false)
  }

  const send = () =>
    run(async () => {
      const result = await requestCodeAction({ phone })
      if (!result.ok) return result.message
      setSent(result.data)
      setWait(result.data.resendIn)
      setCode('')
      return null
    })

  const verify = () =>
    run(async () => {
      const result = await check({ phone: sent?.phone ?? phone, code })
      if (!result.ok) return result.message
      onDone()
      return null
    })

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void (sent ? verify() : send())
      }}
      className="text-start"
    >
      {!sent ? (
        <Field
          key="phone"
          label="شماره موبایل"
          value={phone}
          onChange={setPhone}
          error={error ?? undefined}
          hint={noteFa ?? 'یه کد ۵ رقمی برات می‌فرستیم.'}
          inputMode="tel"
          autoComplete="tel"
          ltr
          required
        />
      ) : (
        <div ref={codeStep}>
          {sent.demoCode && (
            <p className="mb-5 rounded-2xl border border-edge p-4 text-sm leading-loose text-body">
              نسخه‌ی نمایشی: پیامکی فرستاده نشد. کدت اینه:{' '}
              <strong className="font-display text-xl tracking-widest text-brand" data-demo-code>
                {toPersianDigits(sent.demoCode)}
              </strong>
            </p>
          )}
          <Field
            key="code"
            label="کد ۵ رقمی"
            value={code}
            onChange={setCode}
            error={error ?? undefined}
            hint={`کد شماره‌ی ${toPersianDigits(sent.phone)}. تا ۲ دقیقه معتبره.`}
            inputMode="numeric"
            autoComplete="one-time-code"
            ltr
            required
          />
        </div>
      )}

      <Button type="submit" size="lg" loading={pending} className="mt-5 w-full">
        {sent ? submitFa : 'فرستادن کد'}
      </Button>

      {sent && (
        <div className="mt-3 flex flex-wrap justify-between gap-x-4">
          <Button type="button" variant="ghost" disabled={wait > 0 || pending} onClick={() => void send()}>
            {wait > 0 ? `ارسال دوباره، ${toPersianDigits(wait)} ثانیه دیگه` : 'ارسال دوباره'}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setSent(null)
              setError(null)
            }}
          >
            عوض کردن شماره
          </Button>
        </div>
      )}
    </form>
  )
}
